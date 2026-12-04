from contextlib import ExitStack
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

import frappe
import frappe.realtime
from frappe.utils import CallbackManager

from raven.raven_messaging.doctype.raven_message.raven_message import RavenMessage


class TestBotRealtimeDelivery(TestCase):
	def setUp(self):
		# Exercise the production Frappe realtime callbacks in a transaction isolated
		# from other tests. Capture the Redis boundary without notifying live users.
		self.tx = SimpleNamespace(after_commit=CallbackManager(), after_rollback=CallbackManager())
		self.worker = SimpleNamespace()
		context = SimpleNamespace(local=self.worker, db=self.tx, realtime=frappe.realtime)
		stack = ExitStack()
		self.addCleanup(stack.close)
		stack.enter_context(patch.object(frappe.realtime, "frappe", context))
		self.emit = stack.enter_context(patch.object(frappe.realtime, "emit_via_redis"))
		self.message = RavenMessage({
			"doctype": "Raven Message", "name": "synthetic-receipt", "channel_id": "synthetic-channel",
			"message_type": "Text", "text": "<p>Assistant response</p>", "content": "Assistant response",
			"is_bot_message": 1, "bot": "synthetic-bot",
		})

	def created_events(self):
		return [(payload, room) for (event, payload, room), _ in self.emit.call_args_list if event == "message_created"]

	def test_bot_receipt_is_announced_after_commit(self):
		self.message.on_update()
		self.assertEqual(self.created_events(), [])
		self.tx.after_commit.run()
		events = self.created_events()
		self.assertEqual(len(events), 1)
		payload, room = events[0]
		self.assertEqual(room, "doc:Raven Channel/synthetic-channel")
		self.assertEqual(payload["message_id"], self.message.name)
		self.assertEqual(payload["message_details"]["is_bot_message"], 1)
		self.assertEqual(payload["message_details"]["bot"], self.message.bot)

	def test_rolled_back_receipt_never_reaches_readers(self):
		self.message.on_update()
		self.tx.after_rollback.run()
		self.tx.after_commit.run()
		self.assertEqual(self.created_events(), [])

	def test_task_context_delivers_committed_receipt_to_the_channel(self):
		self.worker.task_id = "synthetic-task"
		self.message.on_update()
		self.assertEqual(self.created_events(), [])
		self.tx.after_commit.run()
		self.assertEqual([room for _, room in self.created_events()], ["doc:Raven Channel/synthetic-channel"])

	def test_webhook_uses_numeric_bot_flag_in_created_and_edited_messages(self):
		# The native Raven Incoming Webhook sets Python True before saving the message.
		self.message.is_bot_message = True
		self.message.on_update()
		self.tx.after_commit.run()
		self.message.is_edited = 1
		self.message.on_update()
		for name in ("message_created", "message_edited"):
			with self.subTest(event=name):
				payloads = [payload for (event, payload, _), _ in self.emit.call_args_list if event == name]
				self.assertEqual(len(payloads), 1)
				flag = payloads[0]["message_details"]["is_bot_message"]
				self.assertIs(type(flag), int)
				self.assertEqual(flag, 1)
