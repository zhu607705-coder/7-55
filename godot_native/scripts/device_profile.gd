extends RefCounted
## Choose the movement controls from the pointer, independently of the world layout.

static func uses_touch_controls() -> bool:
	if OS.has_feature("web"):
		# Layout width and browser identity say nothing about the player's pointer.
		return bool(JavaScriptBridge.eval("""matchMedia('(pointer: coarse)').matches ||
			(!matchMedia('(pointer: fine)').matches && navigator.maxTouchPoints > 0)""", true))
	return OS.has_feature("mobile")

static func touch_controls_after(current: bool, event: InputEvent) -> bool:
	if event.device == InputEvent.DEVICE_ID_EMULATION: return current
	if event is InputEventScreenTouch and event.pressed and not event.canceled: return true
	if event is InputEventMouseButton and event.pressed and event.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT, MOUSE_BUTTON_MIDDLE]: return false
	if event is InputEventKey and event.pressed and event.physical_keycode in [KEY_W, KEY_A, KEY_S, KEY_D, KEY_UP, KEY_LEFT, KEY_DOWN, KEY_RIGHT]: return false
	return current
