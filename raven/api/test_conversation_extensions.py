from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

import frappe

from raven.api import conversation_extensions as api


class TestConversationExtensions(TestCase):
	def setUp(self):
		request_context = patch.object(frappe, "local", SimpleNamespace(flags=frappe._dict(in_test=True)))
		request_context.start()
		self.addCleanup(request_context.stop)

	def test_absent_provider_leaves_dictation_disabled(self):
		with patch.object(frappe, "get_hooks", return_value=[]):
			self.assertEqual(api.get_dictation_settings(), {"enabled": False})

	def test_card_provider_runs_after_message_permission_check(self):
		with (
			patch.object(frappe, "has_permission", side_effect=frappe.PermissionError),
			patch.object(frappe, "get_hooks") as hooks,
		):
			with self.assertRaises(frappe.PermissionError):
				api.get_message_card("restricted-message")
			hooks.assert_not_called()

	def test_decision_accepts_only_the_two_native_actions(self):
		with patch.object(frappe, "get_hooks") as hooks, patch.object(api, "_", side_effect=str):
			with self.assertRaises(frappe.ValidationError):
				api.decide_message_action("message", "action", "execute")
			hooks.assert_not_called()

	def test_dictation_checks_channel_permission_before_provider_call(self):
		with (
			patch.object(frappe, "has_permission", side_effect=frappe.PermissionError),
			patch.object(frappe, "get_hooks") as hooks,
		):
			with self.assertRaises(frappe.PermissionError):
				api.transcribe_draft("restricted-channel", "draft.wav", "audio")
			hooks.assert_not_called()
