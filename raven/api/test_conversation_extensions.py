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

	def test_start_voice_transcription_dispatches_uploaded_draft(self):
		with (
			patch.object(frappe, "has_permission") as permission,
			patch.object(api, "get_dictation_settings", return_value={"enabled": True}),
			patch.object(api, "_resolve", return_value={"status": "pending", "job_id": "job"}) as resolve,
		):
			self.assertEqual(
				api.start_voice_transcription("channel", file_id="private-file"),
				{"status": "pending", "job_id": "job"},
			)
		permission.assert_called_once_with("Raven Channel", doc="channel", ptype="read", throw=True)
		resolve.assert_called_once_with(
			"raven_start_voice_transcription", channel_id="channel", message_id=None, file_id="private-file"
		)

	def test_start_voice_transcription_checks_published_message_before_dispatch(self):
		with (
			patch.object(frappe, "has_permission", side_effect=[True, frappe.PermissionError]),
			patch.object(api, "_resolve") as resolve,
		):
			with self.assertRaises(frappe.PermissionError):
				api.start_voice_transcription("channel", message_id="restricted")
			resolve.assert_not_called()

	def test_get_voice_transcription_checks_published_message_before_dispatch(self):
		with (
			patch.object(frappe, "has_permission", side_effect=frappe.PermissionError),
			patch.object(api, "_resolve") as resolve,
		):
			with self.assertRaises(frappe.PermissionError):
				api.get_voice_transcription(message_id="restricted")
			resolve.assert_not_called()

	def test_get_voice_transcription_returns_idle_without_provider(self):
		with patch.object(frappe, "has_permission"), patch.object(frappe, "get_hooks", return_value=[]):
			self.assertEqual(api.get_voice_transcription(message_id="voice"), {"status": "idle"})

	def test_get_voice_transcription_dispatches_job_to_provider(self):
		result = {"status": "done", "text": "Private transcript"}
		with patch.object(api, "_resolve", return_value=result) as resolve:
			self.assertEqual(api.get_voice_transcription(job_id="job"), result)
		resolve.assert_called_once_with("raven_get_voice_transcription", job_id="job", message_id=None)

	def test_voice_transcription_requires_one_selector(self):
		with patch.object(api, "_", side_effect=str):
			with self.assertRaises(frappe.ValidationError):
				api.start_voice_transcription("channel")
			with self.assertRaises(frappe.ValidationError):
				api.get_voice_transcription(job_id="job", message_id="voice")

	def test_get_agent_chat_is_disabled_without_adapter(self):
		with patch.object(frappe, "has_permission"), patch.object(frappe, "get_hooks", return_value=[]):
			self.assertEqual(api.get_agent_chat("channel"), {"enabled": False, "provider_available": False})

	def test_agent_chat_can_remain_disabled_on_one_channel_with_an_adapter(self):
		with patch.object(frappe, "has_permission"), patch.object(api, "_resolve", return_value={"enabled": False}):
			self.assertEqual(api.get_agent_chat("channel"), {"enabled": False})

	def test_read_agent_chat_checks_channel_before_hook(self):
		with (
			patch.object(frappe, "has_permission", side_effect=frappe.PermissionError),
			patch.object(api, "_resolve") as resolve,
		):
			with self.assertRaises(frappe.PermissionError):
				api.get_agent_chat("restricted-channel", bot_user="bot")
			resolve.assert_not_called()

	def test_act_on_agent_chat_passes_conversation_and_options_to_adapter(self):
		with (
			patch.object(frappe, "has_permission") as permission,
			patch.object(api, "_resolve", return_value={"conversation": "fork"}) as resolve,
		):
			self.assertEqual(
				api.act_on_agent_chat("channel", "fork", "bot", "original", '{"mode": "summary"}'),
				{"conversation": "fork"},
			)
		permission.assert_called_once_with("Raven Channel", doc="channel", ptype="read", throw=True)
		resolve.assert_called_once_with(
			"raven_act_on_agent_chat", channel_id="channel", operation="fork", bot_user="bot",
			conversation="original", payload='{"mode": "summary"}',
		)
