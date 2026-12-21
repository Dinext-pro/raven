import frappe
from frappe import _


def _resolve(hook: str, **kwargs):
	for handler in frappe.get_hooks(hook):
		result = frappe.get_attr(handler)(**kwargs)
		if result is not None:
			return result
	return None


@frappe.whitelist(methods=["POST"])
def get_message_card(message_id: str):
	frappe.has_permission("Raven Message", doc=message_id, ptype="read", throw=True)
	return _resolve("raven_message_card", message_id=message_id)


@frappe.whitelist(methods=["POST"])
def decide_message_action(message_id: str, action_id: str, decision: str):
	if decision not in ("confirm", "reject"):
		raise frappe.ValidationError(_("Invalid message action"))
	frappe.has_permission("Raven Message", doc=message_id, ptype="read", throw=True)
	result = _resolve(
		"raven_message_decision", message_id=message_id, action_id=action_id, decision=decision
	)
	if result is None:
		frappe.throw(_("This message action is unavailable"))
	return result


@frappe.whitelist(methods=["GET"])
def get_dictation_settings():
	return _resolve("raven_dictation_settings") or {"enabled": False}


@frappe.whitelist(methods=["POST"])
def transcribe_draft(channel_id: str, filename: str, b64data: str):
	frappe.has_permission("Raven Channel", doc=channel_id, ptype="read", throw=True)
	if not get_dictation_settings().get("enabled"):
		frappe.throw(_("Dictation is unavailable"))
	result = _resolve(
		"raven_transcribe_draft", channel_id=channel_id, filename=filename, b64data=b64data
	)
	if result is None:
		frappe.throw(_("Dictation is unavailable"))
	return result


@frappe.whitelist(methods=["POST"])
def start_voice_transcription(channel_id: str, message_id: str | None = None, file_id: str | None = None):
	if bool(message_id) == bool(file_id):
		raise frappe.ValidationError(_("Select a voice note or a recording"))
	frappe.has_permission("Raven Channel", doc=channel_id, ptype="read", throw=True)
	if message_id:
		frappe.has_permission("Raven Message", doc=message_id, ptype="read", throw=True)
	if not get_dictation_settings().get("enabled"):
		frappe.throw(_("Voice transcription is unavailable"))
	result = _resolve(
		"raven_start_voice_transcription", channel_id=channel_id, message_id=message_id, file_id=file_id
	)
	if result is None:
		frappe.throw(_("Voice transcription is unavailable"))
	return result


@frappe.whitelist(methods=["GET"])
def get_voice_transcription(job_id: str | None = None, message_id: str | None = None):
	if bool(job_id) == bool(message_id):
		raise frappe.ValidationError(_("Select a transcription job or a voice note"))
	if message_id:
		frappe.has_permission("Raven Message", doc=message_id, ptype="read", throw=True)
	return _resolve("raven_get_voice_transcription", job_id=job_id, message_id=message_id) or {"status": "idle"}


@frappe.whitelist(methods=["GET"])
def get_agent_chat(channel_id: str, bot_user: str | None = None, conversation: str | None = None):
	frappe.has_permission("Raven Channel", doc=channel_id, ptype="read", throw=True)
	result = _resolve(
		"raven_get_agent_chat", channel_id=channel_id, bot_user=bot_user, conversation=conversation
	)
	if result is not None:
		return result
	return {"enabled": False, "provider_available": bool(frappe.get_hooks("raven_get_agent_chat"))}


@frappe.whitelist(methods=["POST"])
def act_on_agent_chat(
	channel_id: str,
	operation: str,
	bot_user: str | None = None,
	conversation: str | None = None,
	payload: dict | str | None = None,
):
	frappe.has_permission("Raven Channel", doc=channel_id, ptype="read", throw=True)
	result = _resolve(
		"raven_act_on_agent_chat", channel_id=channel_id, operation=operation,
		bot_user=bot_user, conversation=conversation, payload=payload,
	)
	if result is None:
		frappe.throw(_("This chat action is unavailable."))
	return result
