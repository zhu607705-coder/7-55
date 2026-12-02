extends Node
## Browser capabilities only. State remains the sole save/progression authority.
signal import_finished(message: String)
signal chapter_import_blocked(message: String)
signal save_feedback(message: String)
signal display_feedback(message: String)
const TreePauseLease=preload("res://scripts/platform/tree_pause_lease.gd")
const PauseOverlay=preload("res://scripts/ui/native_pause_overlay.gd")
var IMPORT_PATH: String:
	get: return state.ProfileStorage.file("web-save-import.json")
var EXPORT_PATH: String:
	get: return state.ProfileStorage.file("web-save-export.json")
const MAX_SAVE_BYTES := 48 * 1024 * 1024
const SNAPSHOT_INTERVAL := 0.25
const SAVE_SYNC_INTERVAL_MS := 2000
const SAVE_ATTEMPT_MS := 60000
const MAX_SAVE_SYNC_REQUESTS := 30
var shell: Control
var state: Node
var _browser: JavaScriptObject
var _display_callback: JavaScriptObject
var _file_callback: JavaScriptObject
var _visibility_callback: JavaScriptObject
var _touch_cancel_callback: JavaScriptObject
var _snapshot_left := 0.0
var _document_hidden := false
var _document_focused := true
var _owns_tree_pause := false
var _content_loading := false
var _suspended := false
var _hidden_audio: Array[Dictionary] = []
var _hidden_director: WeakRef
var _owns_director_pause := false
var _persistence_host: Variant
var _save_callback: JavaScriptObject
var _save_token := 0
var _save_digest := ""
var _save_path := ""
var _save_observed_digest := ""
var _save_acknowledged_digest := ""
var _save_pending := false
var _save_error := ""
var _save_explicit := false
var _save_started_ms := 0
var _save_sync_requests := 0
var _save_last_sync_ms := 0
# Observation only: count the original controller signal, never dispatch it.
var _observed_dorm_prop_actions := 0
var _accepted_theater_exits := 0

func setup(owner_shell: Control, owner_state: Node) -> void:
	shell = owner_shell
	state = owner_state
	if not state.action_completed.is_connected(_observe_world_action): state.action_completed.connect(_observe_world_action)
	if not state.action_completed.is_connected(_observe_theater_exit): state.action_completed.connect(_observe_theater_exit)
	process_mode = Node.PROCESS_MODE_ALWAYS
	PauseOverlay.set_environment_blocked(get_tree(),false)
	if not OS.has_feature("web"): return
	# Keep the transport private; the public surface can only read a fresh copy.
	# A callback cannot return a value across Godot's JS bridge, hence the cache.
	JavaScriptBridge.eval("""(() => {
		window.install755SceneOrientation?.();
		let snapshot = '{}';
		let input = null;
		let visibilityHandler = null;
		let focusHandler = null;
		let blurHandler = null;
		let canvasFocusHandler = null;
		let canvasBlurHandler = null;
		let inputFocusHandler = null;
		let documentFocusHandler = null;
		let documentBlurHandler = null;
		let disposed = false;
		let touchCancelHandler = null;
		let saveWatch = null;
		let saveUncommitted = false;
		const beforeUnload = event => {
			if (!saveUncommitted) return;
			event.preventDefault(); event.returnValue = '';
		};
		window.addEventListener('beforeunload', beforeUnload);
		function cancelSaveWatch() {
			if (saveWatch && saveWatch.timer) clearTimeout(saveWatch.timer);
			if (saveWatch && saveWatch.timeout) clearTimeout(saveWatch.timeout);
			saveWatch = null;
		}
		Object.defineProperty(window, '__GODOT_755__', {
			configurable: true,
			value: Object.freeze({ snapshot: () => JSON.parse(snapshot) })
		});
		window.__GODOT_755_HOST__ = {
			publish: raw => { snapshot = raw; window.__GODOT_755_ORIENTATION__?.update(JSON.parse(raw).presentation); },
			install: receive => {
				input = document.createElement('input');
				input.type = 'file'; input.accept = '.json,application/json';
				input.id = 'godot-save-import'; input.hidden = true;
				input.addEventListener('change', () => {
					const file = input.files && input.files[0];
					if (!file) return;
					if (file.size > 48 * 1024 * 1024) { receive('', 'too_large'); return; }
					const reader = new FileReader();
					reader.onload = () => receive(String(reader.result), '');
					reader.onerror = () => receive('', 'read_error');
					reader.readAsText(file, 'UTF-8');
				});
				document.body.appendChild(input);
			},
			chooseFile: () => { input.value = ''; input.click(); },
			observeVisibility: receive => {
				const canvas = document.getElementById('canvas');
				let windowFocused = document.hasFocus();
				let trustedCanvasTouch = false;
				// Godot 4.7.1 moves text focus to its sibling IME or virtual
				// keyboard element. Those are part of the game, not a window exit.
				const gameHasFocus = () => {
					const active = document.activeElement;
					if (!canvas || active === canvas) return true;
					if (!active || active.parentElement !== canvas.parentElement) return false;
					if (active.matches('div.ime[contenteditable="true"]')) return true;
					return active.matches('input:not([type="file"]), textarea') &&
						active.style.position === 'absolute' && active.style.zIndex === '-1' &&
						!active.disabled;
				};
				visibilityHandler = () => {
					const hidden = document.hidden;
					const gameFocused = gameHasFocus();
					if (hidden || !gameFocused) trustedCanvasTouch = false;
					if (!disposed) receive(hidden, gameFocused && ((windowFocused && document.hasFocus()) || trustedCanvasTouch));
				};
				focusHandler = () => { windowFocused = true; visibilityHandler(); };
				blurHandler = () => { windowFocused = false; trustedCanvasTouch = false; visibilityHandler(); };
				canvasFocusHandler = () => { windowFocused = document.hasFocus(); visibilityHandler(); };
				// During blur, activeElement may temporarily be body. Wait until the
				// focus handoff settles so an internal text edit never pauses a frame.
				canvasBlurHandler = () => { Promise.resolve().then(visibilityHandler); };
				documentFocusHandler = () => { windowFocused = document.hasFocus(); visibilityHandler(); };
				documentBlurHandler = canvasBlurHandler;
				// Some Android browsers keep hasFocus() false after leaving
				// fullscreen even while a trusted touch reaches the visible canvas.
				// Resume before Godot receives that touch; real blur/hidden revokes it.
				inputFocusHandler = event => {
					if (document.hidden) return;
					if (!gameHasFocus()) canvas?.focus();
					if (event.isTrusted && event.target === canvas && (event.type === 'touchstart' || event.pointerType === 'touch')) trustedCanvasTouch = true;
					windowFocused = document.hasFocus(); visibilityHandler();
				};
				document.addEventListener('visibilitychange', visibilityHandler);
				document.addEventListener('focusin', documentFocusHandler);
				document.addEventListener('focusout', documentBlurHandler);
				window.addEventListener('focus', focusHandler);
				window.addEventListener('blur', blurHandler);
				canvas?.addEventListener('focus', canvasFocusHandler);
				canvas?.addEventListener('blur', canvasBlurHandler);
				for (const name of ['pointerdown', 'touchstart', 'keydown']) canvas?.addEventListener(name, inputFocusHandler, true);
				visibilityHandler();
			},
			observeTouchCancel: receive => {
				// The pinned engine maps touchcancel to an ordinary release.
				// Capture first, so native owners see a cancelled release instead.
				touchCancelHandler = event => {
					if (event.target !== document.getElementById('canvas')) return;
					receive(JSON.stringify(Array.from(event.changedTouches, touch => touch.identifier)));
				};
				window.addEventListener('touchcancel', touchCancelHandler, true);
			},
			readLegacySave: index => {
				const keys = ['seven_fifty_five_state', 'seven_fifty_five_state_backup'];
				try { return index === 0 || index === 1 ? (localStorage.getItem(keys[index]) || '') : ''; }
				catch (_) { return ''; }
			},
			watchSave: (token, absolutePath, receive) => {
				cancelSaveWatch(); saveUncommitted = true;
				const watch = { token, timer: null, timeout: null, deadline: Date.now() + 60000 };
				saveWatch = watch;
				const current = () => saveWatch === watch;
				const fail = code => {
					if (!current()) return;
					cancelSaveWatch(); receive(token, null, code);
				};
				watch.timeout = setTimeout(() => fail('timeout'), 60000);
				if (!/^\\/userfs\\/(?:[^/]+\\/)*save\\.json$/.test(absolutePath) || absolutePath.split('/').includes('..')) { fail('invalid_path'); return; }
				if (typeof indexedDB === 'undefined') { fail('unavailable'); return; }
				async function read() {
					if (!current()) return;
					if (Date.now() >= watch.deadline) { fail('timeout'); return; }
					let db;
					try {
						db = await new Promise((resolve, reject) => {
							const request = indexedDB.open('/userfs');
							request.onupgradeneeded = () => { request.transaction.abort(); reject(new Error('missing_database')); };
							request.onsuccess = () => resolve(request.result);
							request.onerror = () => reject(request.error);
						});
						if (!current()) return;
						if (!db.objectStoreNames.contains('FILE_DATA')) throw new Error('missing_store');
						const value = await new Promise((resolve, reject) => {
							const tx = db.transaction('FILE_DATA', 'readonly');
							const request = tx.objectStore('FILE_DATA').get(absolutePath);
							tx.oncomplete = () => resolve(request.result);
							tx.onerror = tx.onabort = () => reject(tx.error || new Error('read_failed'));
						});
						if (!current()) return;
						if (value && value.contents != null) {
							const raw = value.contents;
							const bytes = ArrayBuffer.isView(raw) ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
							if (!bytes || bytes.byteLength > 8 * 1024 * 1024) throw new Error('invalid_contents');
							// The native owner hashes the actual bytes. This also works on
							// ordinary HTTP, where WebCrypto is unavailable.
							receive(token, bytes, '');
						}
					} catch (_) { fail('read_failed'); return; }
					finally { if (db) db.close(); }
					if (current()) watch.timer = setTimeout(read, 100);
				}
				watch.timer = setTimeout(read, 0);
			},
			finishSave: (token, accepted) => {
				if (!saveWatch || saveWatch.token !== token) return;
				cancelSaveWatch(); if (accepted) saveUncommitted = false;
			},
			dispose: () => {
				disposed = true;
				cancelSaveWatch();
				window.__GODOT_755_ORIENTATION__?.dispose();
				window.removeEventListener('beforeunload', beforeUnload);
				if (input) input.remove();
				if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
				if (documentFocusHandler) document.removeEventListener('focusin', documentFocusHandler);
				if (documentBlurHandler) document.removeEventListener('focusout', documentBlurHandler);
				if (focusHandler) window.removeEventListener('focus', focusHandler);
				if (blurHandler) window.removeEventListener('blur', blurHandler);
				const canvas = document.getElementById('canvas');
				if (canvasFocusHandler) canvas?.removeEventListener('focus', canvasFocusHandler);
				if (canvasBlurHandler) canvas?.removeEventListener('blur', canvasBlurHandler);
				if (inputFocusHandler) for (const name of ['pointerdown', 'touchstart', 'keydown']) canvas?.removeEventListener(name, inputFocusHandler, true);
				if (touchCancelHandler) window.removeEventListener('touchcancel', touchCancelHandler, true);
				delete window.__GODOT_755__;
			}
		};
	})()""", true)
	_browser = JavaScriptBridge.get_interface("__GODOT_755_HOST__")
	JavaScriptBridge.eval("delete window.__GODOT_755_HOST__", true)
	_file_callback = JavaScriptBridge.create_callback(_on_browser_file)
	_browser.install(_file_callback)
	_visibility_callback = JavaScriptBridge.create_callback(_on_browser_visibility)
	_browser.observeVisibility(_visibility_callback)
	_touch_cancel_callback = JavaScriptBridge.create_callback(_on_browser_touch_cancel)
	_browser.observeTouchCancel(_touch_cancel_callback)
	_save_callback = JavaScriptBridge.create_callback(_on_save_observation)
	_persistence_host = _browser
	_publish_snapshot()

func _observe_world_action(action: String, _before: Dictionary, _after: Dictionary, _result: Dictionary) -> void:
	if action == "c2_dorm_prop": _observed_dorm_prop_actions += 1

func _on_browser_touch_cancel(args: Array) -> void:
	if args.size()!=1 or not args[0] is String:return
	var ids:Variant=JSON.parse_string(args[0])
	if not ids is Array or ids.size()>32:return
	for id:Variant in ids:
		if not (id is int or id is float) or id<0 or id>2147483647 or id!=floorf(id):continue
		var event:=InputEventScreenTouch.new()
		event.index=int(id);event.pressed=false;event.canceled=true
		if is_instance_valid(shell) and is_instance_valid(shell.active_game) and shell.active_game.has_method("cancel_browser_touch"):
			shell.active_game.cancel_browser_touch(event)
		else:Input.parse_input_event(event)

func _current_save_digest() -> String:
	return state.current_save_digest() if state != null else ""

func _force_save_sync() -> void:
	# Official Godot API requests a sync; only the independently observed backing
	# database bytes below constitute completion, rather than FileAccess.close().
	if OS.has_feature("web"): JavaScriptBridge.force_fs_sync()

func _request_save_sync(now_ms: int) -> void:
	# These are official sync requests, never a claim that IDB committed bytes.
	_save_sync_requests += 1
	_save_last_sync_ms = now_ms
	_force_save_sync()

func _advance_save_sync(now_ms: int) -> void:
	if not _save_pending or _persistence_host == null: return
	# Keep the original attempt and JS watchdog. Slow frames cannot turn this
	# into extra State writes, new tokens, or a continuously extended deadline.
	if now_ms - _save_started_ms >= SAVE_ATTEMPT_MS or _save_sync_requests >= MAX_SAVE_SYNC_REQUESTS: return
	if now_ms - _save_last_sync_ms >= SAVE_SYNC_INTERVAL_MS: _request_save_sync(now_ms)

func _begin_save_persistence(digest: String, explicit: bool = false) -> int:
	_save_token += 1
	_save_digest = digest
	_save_path = state.SAVE_PATH
	_save_observed_digest = ""
	_save_pending = true
	_save_error = ""
	_save_explicit = _save_explicit or explicit
	_save_started_ms = Time.get_ticks_msec()
	_save_sync_requests = 0
	_save_last_sync_ms = _save_started_ms
	if explicit: save_feedback.emit("正在保存…")
	_request_save_sync(_save_started_ms)
	_persistence_host.watchSave(_save_token, ProjectSettings.globalize_path(state.SAVE_PATH), _save_callback)
	return _save_token

func _observe_save_digest(digest: String) -> void:
	# Do not retry a failed observation every frame. An explicit Save or a new
	# successful native write starts a fresh bounded attempt.
	if _persistence_host != null and not digest.is_empty() and (digest != _save_digest or state.SAVE_PATH != _save_path):
		_begin_save_persistence(digest)
	elif _save_pending and state.SAVE_PATH != _save_path:
		_finish_save_persistence(false, "profile_changed")

func _on_save_observation(args: Array) -> void:
	if args.size() != 3 or typeof(args[0]) not in [TYPE_INT, TYPE_FLOAT] or int(args[0]) != _save_token or not _save_pending: return
	if state.SAVE_PATH != _save_path:
		_finish_save_persistence(false, "profile_changed")
		return
	var error := str(args[2])
	if not error.is_empty():
		_finish_save_persistence(false, error)
		return
	var bytes: PackedByteArray
	if args[1] is PackedByteArray: bytes = args[1]
	elif args[1] is JavaScriptObject and JavaScriptBridge.is_js_buffer(args[1]): bytes = JavaScriptBridge.js_buffer_to_packed_byte_array(args[1])
	else: return
	var hashing := HashingContext.new()
	hashing.start(HashingContext.HASH_SHA256)
	hashing.update(bytes)
	_save_observed_digest = hashing.finish().hex_encode()
	if _save_observed_digest == _save_digest: _finish_save_persistence(true, "")

func _finish_save_persistence(accepted: bool, error: String) -> void:
	_save_pending = false
	_save_error = error
	if accepted: _save_acknowledged_digest = _save_digest
	if _persistence_host != null: _persistence_host.finishSave(_save_token, accepted)
	if _save_explicit:
		save_feedback.emit("已保存" if accepted else "保存尚未完成，请重试或导出存档；暂时不要刷新页面。")
	_save_explicit = false

func request_save() -> void:
	if not state.save_game():
		save_feedback.emit("测试会话不覆盖正式存档")
		return
	var digest := _current_save_digest()
	if _persistence_host == null or digest.is_empty():
		save_feedback.emit("保存尚未完成，请重试或导出存档；暂时不要刷新页面。")
		return
	_begin_save_persistence(digest, true)

func read_save_persistence() -> Dictionary:
	return {"pending": _save_pending, "token": _save_token, "digest": _save_digest, "observedDigest": _save_observed_digest, "acknowledgedDigest": _save_acknowledged_digest, "error": _save_error, "startedMs": _save_started_ms, "syncRequests": _save_sync_requests, "lastSyncMs": _save_last_sync_ms}

func _on_browser_visibility(args: Array) -> void:
	if args.size()!=2 or not args[0] is bool or not args[1] is bool:return
	_document_hidden=args[0];_document_focused=args[1]
	_update_suspension()

func _remember_audio(node: Node) -> void:
	if node is AudioStreamPlayer and node.has_stream_playback():
		var director: Node = shell.audio_director
		var prefix_paused: bool = is_instance_valid(director) and director.is_ancestor_of(node) and director._id_paused(str(node.get_meta("cue_id", "")))
		_hidden_audio.append({"player": weakref(node), "playback": weakref(node.get_stream_playback()), "manual_paused": TreePauseLease.original_pause(get_tree(),node) and not prefix_paused})
		# Freeze this playback before later nodes and focus handlers can spend time.
		# Its original pause ownership has already been captured above.
		node.stream_paused = true
	for child: Node in node.get_children(): _remember_audio(child)

func _same_hidden_playback(record: Dictionary) -> AudioStreamPlayer:
	var player: AudioStreamPlayer = record.player.get_ref()
	var playback: AudioStreamPlayback = record.playback.get_ref()
	if not is_instance_valid(player) or player.is_queued_for_deletion() or playback == null or not player.has_stream_playback(): return null
	return player if player.get_stream_playback() == playback else null

func _remember_unowned_audio(node: Node, records: Array[Dictionary]) -> void:
	if node is AudioStreamPlayer and node.has_stream_playback():
		var captured := false
		for record: Dictionary in _hidden_audio:
			if _same_hidden_playback(record) == node:
				captured = true
				break
		if not captured:
			records.append({"player": weakref(node), "playback": weakref(node.get_stream_playback()), "manual_paused": node.stream_paused})
	for child: Node in node.get_children(): _remember_unowned_audio(child,records)

func _apply_visibility(hidden: bool) -> void:
	_document_hidden=hidden
	_update_suspension()

func _apply_focus(focused: bool) -> void:
	_document_focused=focused
	_update_suspension()

func set_content_loading(loading: bool) -> void:
	_content_loading=loading
	_update_suspension()

func _update_suspension() -> void:
	# Ordinary phone/world/reading surfaces have no player pause latch. This
	# transient platform owner only protects clocks, input and browser audio.
	# Real-time activities retain their own explicit pause/Continue boundary.
	var blocked:=_document_hidden or not _document_focused or _content_loading
	PauseOverlay.set_environment_blocked(get_tree(),blocked)
	if _document_hidden and is_instance_valid(shell.active_game) and shell.active_game.has_method("on_browser_hidden"):
		shell.active_game.on_browser_hidden()
	if is_instance_valid(shell.active_game) and shell.active_game.has_method("set_platform_suspended"):
		shell.active_game.set_platform_suspended(blocked)
	_apply_suspension(blocked)

func _apply_suspension(hidden: bool) -> void:
	if hidden == _suspended:
		# SceneTree resume may notify its audio players while another owner
		# (such as a hidden browser tab) still needs them paused.
		if hidden:
			for record: Dictionary in _hidden_audio:
				var player := _same_hidden_playback(record)
				if player != null: player.stream_paused = true
		_publish_snapshot()
		return
	_suspended = hidden
	if hidden:
		TreePauseLease.begin(get_tree(),self)
		_owns_tree_pause=true
		_hidden_audio.clear()
		_remember_audio(shell)
		var director: Node = shell.audio_director
		if is_instance_valid(director):
			_hidden_director = weakref(director)
			_owns_director_pause = director.pause_for_platform()
		# Deliver the existing cancellation/pause boundary before background time
		# can enter an audition fallback, charge session, or active pointer hold.
		shell.propagate_notification(NOTIFICATION_APPLICATION_FOCUS_OUT)
		shell.propagate_notification(NOTIFICATION_WM_WINDOW_FOCUS_OUT)
		if is_instance_valid(shell.active_game) and shell.active_game.has_method("set_platform_suspended"):shell.active_game.set_platform_suspended(true)
		_release_browser_input()
		TreePauseLease.enforce(get_tree())
		for record: Dictionary in _hidden_audio:
			var player := _same_hidden_playback(record)
			if player != null: player.stream_paused = true
	else:
		# SceneTree unpause itself changes AudioStreamPlayer pause flags. Preserve
		# newer playbacks for which this boundary never acquired a resume lease.
		var replacements: Array[Dictionary] = []
		_remember_unowned_audio(shell,replacements)

		var director: Node = _hidden_director.get_ref() if _hidden_director != null else null
		if is_instance_valid(director) and _owns_director_pause: director.resume_from_platform()
		shell.propagate_notification(NOTIFICATION_APPLICATION_FOCUS_IN)
		shell.propagate_notification(NOTIFICATION_WM_WINDOW_FOCUS_IN)
		var overrides: Array[Dictionary] = []
		for record: Dictionary in _hidden_audio:
			var player := _same_hidden_playback(record)
			if player == null: continue
			var owner_paused: bool = is_instance_valid(director) and director.is_ancestor_of(player) and ((director._platform_pause_at >= 0 and not TreePauseLease.owns_clock(get_tree(),director)) or director._id_paused(str(player.get_meta("cue_id", ""))))
			overrides.append({"player":weakref(player),"playback":weakref(player.get_stream_playback()),"manual_paused":bool(record.manual_paused) or owner_paused})
		overrides.append_array(replacements)
		if _owns_tree_pause:TreePauseLease.release(get_tree(),self,overrides)
		_owns_tree_pause=false
		_hidden_audio.clear()
		_hidden_director = null
		_owns_director_pause = false
	# rAF may stop completely in the background. Publish this event's result
	# synchronously rather than presenting a stale cached foreground snapshot.
	_publish_snapshot()

func _release_browser_input() -> void:
	# Input's C++ release_pressed_events is not a public GDScript API. Release
	# the physical controls used by this runtime through the normal event port.
	for code: int in [KEY_W, KEY_A, KEY_S, KEY_D, KEY_Q, KEY_E, KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT, KEY_SPACE, KEY_ENTER, KEY_SHIFT]:
		if not Input.is_physical_key_pressed(code) and not Input.is_key_pressed(code): continue
		var event := InputEventKey.new()
		event.keycode = code; event.physical_keycode = code; event.pressed = false
		Input.parse_input_event(event)
	for action: StringName in InputMap.get_actions(): Input.action_release(action)

func request_import() -> void:
	if OS.has_feature("web") and _browser != null: _browser.chooseFile()

func legacy_save_available() -> bool:
	return _browser != null and (not str(_browser.readLegacySave(0)).is_empty() or not str(_browser.readLegacySave(1)).is_empty())

func import_legacy_save() -> Dictionary:
	if _browser == null: return {"ok": false, "message": "未找到原网页存档。"}
	for index: int in 2:
		var raw := str(_browser.readLegacySave(index))
		if raw.is_empty(): continue
		var result := import_text(raw)
		if result.get("chapterLocked", false): return result
		if result.get("ok", false):
			if index == 1: result.message = "已从原网页版备份恢复。\n" + str(result.message)
			return result
	return {"ok": false, "message": "原网页存档未通过校验，当前进度与原网页数据均已保留。"}

func export_save() -> Error:
	var error: Error = state.export_save(EXPORT_PATH)
	if error != OK: return error
	var bytes := FileAccess.get_file_as_bytes(EXPORT_PATH)
	DirAccess.remove_absolute(EXPORT_PATH)
	if OS.has_feature("web"):
		JavaScriptBridge.download_buffer(bytes, "7-55-godot-save.json", "application/json")
	return OK

func _on_browser_file(args: Array) -> void:
	if args.size() != 2: return
	if str(args[1]) == "too_large":
		import_finished.emit("文件过大，不是有效存档。")
		return
	if not str(args[1]).is_empty():
		import_finished.emit("无法读取存档文件，当前进度未改变。")
		return
	# The same bounded importer validates both native and legacy browser saves.
	# No browser callback can supply an action, checkpoint, or progression flag.
	var result := import_text(str(args[0]))
	if result.get("chapterLocked", false):
		_notify_chapter_import_blocked.call_deferred(str(result.message))
		return
	import_finished.emit(str(result.message))

func _notify_chapter_import_blocked(message: String) -> void:
	chapter_import_blocked.emit(message)

func import_text(text: String) -> Dictionary:
	if text.to_utf8_buffer().size() > MAX_SAVE_BYTES:
		return {"ok": false, "message": "文件过大，不是有效存档。"}
	var file := FileAccess.open(IMPORT_PATH, FileAccess.WRITE)
	if file == null: return {"ok": false, "message": "无法读取存档文件，当前进度未改变。"}
	file.store_string(text)
	file.close()
	var result: Dictionary = state.import_save(IMPORT_PATH)
	DirAccess.remove_absolute(IMPORT_PATH)
	return result

func toggle_fullscreen() -> void:
	var display := JavaScriptBridge.get_interface("__GODOT_755_ORIENTATION__")
	if display == null: return
	if _display_callback == null:
		_display_callback = JavaScriptBridge.create_callback(_on_display_feedback)
	display.toggleFullscreen(_display_callback)

func _on_display_feedback(args: Array) -> void:
	if not args.is_empty(): display_feedback.emit(str(args[0]))

func storage_note() -> String:
	if not OS.is_userfs_persistent(): return "浏览器未提供持久存储；请导出存档以保留进度。"
	return "进度保存在当前浏览器中；清理网站数据会移除存档，可导出备份。"

func download_picture(image: Image) -> void:
	if OS.has_feature("web"): JavaScriptBridge.download_buffer(image.save_png_to_buffer(), "7-55-screenshot.png", "image/png")

func _process(delta: float) -> void:
	if not OS.has_feature("web") or _browser == null: return
	_advance_save_sync(Time.get_ticks_msec())
	_snapshot_left -= delta
	if _snapshot_left <= 0:
		_snapshot_left = SNAPSHOT_INTERVAL
		_publish_snapshot()

func _publish_snapshot() -> void:
	if _browser != null:
		_observe_save_digest(_current_save_digest())
		_browser.publish(JSON.stringify(read_snapshot()))

func _rect(value: Rect2) -> Dictionary:
	return {"x": value.position.x, "y": value.position.y, "width": value.size.x, "height": value.size.y}

func _json_value(value: Variant) -> Variant:
	if value is Vector2 or value is Vector2i: return {"x": value.x, "y": value.y}
	if value is Vector3 or value is Vector3i: return {"x": value.x, "y": value.y, "z": value.z}
	if value is Rect2: return _rect(value)
	if value is Dictionary:
		var result: Dictionary = {}
		for key: Variant in value: result[str(key)] = _json_value(value[key])
		return result
	if value is Array:
		var result: Array = []
		for item: Variant in value: result.append(_json_value(item))
		return result
	if value == null or value is bool or value is int or value is float or value is String: return value
	return null

func _properties(object: Object, names: Array) -> Dictionary:
	var result: Dictionary = {}
	if not is_instance_valid(object): return result
	for property: Dictionary in object.get_property_list():
		if property.name in names: result[property.name] = _json_value(object.get(property.name))
	return result

func _control_rect(control: Control) -> Rect2:
	if is_instance_valid(shell.active_game) and shell.active_game.is_ancestor_of(control) and shell.active_game.has_method("activity_control_rect"):
		return shell.active_game.activity_control_rect(control)
	var rect := control.get_global_rect()
	if control.get_viewport() == shell.world_viewport:
		var surface: Rect2 = shell.world_view.get_global_rect()
		var factor: Vector2 = surface.size / Vector2(shell.world_viewport.size)
		rect = Rect2(surface.position + rect.position * factor, rect.size * factor)
	return rect

# Read-only render observations. Convert the SubViewport once, then let the
# browser runner map root logical pixels through the actual canvas CSS bounds.
func _world_root_point(point: Vector2) -> Vector2:
	var pixel: Vector2 = shell.world.get_global_transform_with_canvas() * point
	if shell.world.get_viewport() == shell.world_viewport:
		var surface: Rect2 = shell.world_view.get_global_rect()
		return surface.position + pixel * surface.size / Vector2(shell.world_viewport.size)
	return pixel

func _world_input_observation() -> Dictionary:
	var view: Control = shell.world
	var observed: Dictionary = view.mobile_control_observation
	var geometry_available: bool = view.mobile_exploration and shell.world_frame.is_visible_in_tree() and observed.get("world_key", "") == view.world_key and observed.get("size", Vector2.ZERO) == view.size and observed.get("display_scale", -1.0) == view.hud_display_scale() and int(observed.get("frame", -10)) >= Engine.get_process_frames() - 2
	var metrics: Dictionary = observed.metrics if geometry_available else {}
	var stick: Rect2 = metrics.get("stick", Rect2())
	var target_rows: Array = []
	for target: Dictionary in view.targets:
		var source: Vector2 = view._target_point(target)
		var local: Vector2 = view.world_to_view(source)
		target_rows.append({"id": str(target.get("id", "")), "label": str(target.get("label", "")), "point": _json_value(_world_root_point(local)), "worldPoint": _json_value(source), "distance": view._distance(target), "radius": view.target_radius(target)})
	var owners: Array = []
	for index: Variant in view.direct_gestures.pointers:
		owners.append({"index": index, "role": str(view.direct_gestures.pointers[index].role)})
	if view.mobile_stick_id>=0:owners.append({"index":view.mobile_stick_id,"role":"stick"})
	var plaque: Dictionary = {"visible": false}
	if is_instance_valid(view.selected_overlay):
		var overlay: Control = view.selected_overlay
		plaque = {"visible": overlay.plaque.is_visible_in_tree(), "rect": _rect(_control_rect(overlay.plaque)), "text": overlay.object_heading.text}
	return {"dormPropActions": _observed_dorm_prop_actions, "geometryAvailable": geometry_available, "geometryFrame": observed.get("frame", -1) if geometry_available else -1, "scheme": metrics.get("scheme", ""), "gestureArea": _rect(metrics.get("gestureArea", Rect2())), "stick": _json_value(_world_root_point(stick.get_center())) if geometry_available and metrics.has("stick") else null, "stickRect": _rect(Rect2(_world_root_point(stick.position), _world_root_point(stick.end) - _world_root_point(stick.position))) if geometry_available and stick.has_area() else {}, "confirmRect": _rect(metrics.get("interact", Rect2())), "targets": target_rows, "owners": owners, "mouseOwned": view.direct_gestures.pointers.has(-999), "routeWaypointCount":view.floor_route.waypoints.size(), "inventoryOwned": view._inventory_owns_pointer(), "modalVisible": is_instance_valid(shell.modal), "plaque": plaque}

func _visible_controls(node: Node, controls: Array, audio: Array, video: Array) -> void:
	if node is Control and node.is_visible_in_tree() and (node.get_viewport() != shell.world_viewport or shell.world_frame.is_visible_in_tree()) and (node is BaseButton or node is LineEdit or node is Label or node.name in ["ControlBrightness", "LibraryWorldDocumentScroll", "C35CampusPinMap"]):
		var text := str(node.text) if node is Button or node is Label or node is LineEdit else ""
		controls.append({"name": str(node.name), "text": text, "type": node.get_class(), "rect": _rect(_control_rect(node)), "disabled": node.disabled if node is BaseButton else false, "itemId": str(node.get("item_id")) if node.get_script() == preload("res://scripts/ui/inventory_item.gd") else ""})
	if node is AudioStreamPlayer:
		audio.append({"name": str(node.name), "playing": node.playing, "paused": node.stream_paused, "position": node.get_playback_position() if node.playing else 0.0, "stream": node.stream.resource_path if node.stream != null else "", "asset": str(node.get_meta("asset", "")), "cueId": str(node.get_meta("cue_id", "")), "channel": str(node.get_meta("channel", "")), "length": node.stream.get_length() if node.stream != null else 0.0})
	if node is VideoStreamPlayer:
		video.append({"name": str(node.name), "playing": node.is_playing(), "paused": node.paused, "position": node.stream_position, "stream": node.stream.resource_path if node.stream != null else ""})
	for child: Node in node.get_children(): _visible_controls(child, controls, audio, video)

func _observe_theater_exit(action: String,previous: Dictionary,_next: Dictionary,result: Dictionary) -> void:
	if action=="c3_target:theater_exit" and str(previous.get("native",{}).get("scene",""))=="theater_interior" and str(result.get("scene",""))=="campus_qizhen_loop":
		_accepted_theater_exits+=1

func read_snapshot() -> Dictionary:
	var controls: Array = []
	var audio: Array = []
	var video: Array = []
	_visible_controls(shell, controls, audio, video)
	_visible_controls(shell.get_node("/root/CloudSaves"), controls, audio, video)
	for view: Node in get_tree().get_nodes_in_group(PauseOverlay.GROUP):
		if view.is_open():
			_visible_controls(view.surface, controls, audio, video)
	var game: Dictionary = {}
	if is_instance_valid(shell.active_game):
		var active: Control = shell.active_game
		game = _properties(active, ["phase", "elapsed", "blocks", "misses", "hold_ms", "paused", "pause_reason", "platform_suspended", "dragging", "done", "dialogue_index", "display_scale", "field", "mode", "running", "chase_presentation_error"])
		game["script"] = active.get_script().resource_path
		game["rect"] = _rect(active.get_global_rect())
		if active.has_method("activity_snapshot"):game["activity"]=active.activity_snapshot()
		if active.get_script().resource_path == "res://scripts/games/theater_shadow_rehearsal.gd":
			game["rehearsal"] = active.geometry_snapshot()
		if game.has("field"):
			var field: Rect2 = active.get("field")
			game["field"] = _rect(active.get_global_transform() * field)
		if active.get_script().resource_path == "res://scripts/games/prologue_interception.gd":
			if active.phase in ["success", "signal_loss"]:
				game["receipt"] = _json_value(active.success_view.read_presentation())
			game["session"] = _properties(active.session, ["phase", "board_x", "stage", "completed_stages", "total_misses", "reviewing", "cards", "collected", "hint"])
			game.session["missing"] = active.session.missing()
			game.session["current"] = active.session.current().duplicate(true)
		if active.get_script().resource_path == "res://scripts/ui/minigame_host.gd" and active.mode == "chase":
			game["model"] = _properties(active.model, ["status", "distance", "lane", "charge", "air_height", "air_velocity", "collisions", "tick"])
			if is_instance_valid(active.native_chase_view):
				var view: Control = active.native_chase_view
				game["nativeChaseView"] = _properties(view, ["ready3d", "presented", "failure_reason", "animation_seconds", "viewport_resolution", "quality"])
				game.nativeChaseView["picture"] = _rect(view.get_global_rect())
				game.nativeChaseView["heroPosition"] = _json_value(view.hero.position) if is_instance_valid(view.hero) else null
				game.nativeChaseView["meshInstances"] = view.viewport3d.find_children("*", "MeshInstance3D", true, false).size() if is_instance_valid(view.viewport3d) else 0
		elif active.get_script().resource_path == "res://scripts/presentation/chase_transition_3d_presenter.gd":
			game["rideTransition"] = _properties(active, ["stage", "frame", "status", "ready3d"])
			game.rideTransition["picture"] = _rect(active.film_rect())
			game.rideTransition["viewport_resolution"] = _json_value(active.view3d.size) if is_instance_valid(active.view3d) else null
	var world: Dictionary = {}
	if is_instance_valid(shell.world):
		world = _properties(shell.world, ["scene_id", "player", "camera", "zoom", "size", "mobile_exploration", "last_zone", "last_vehicle", "subtitle", "subtitle_left", "nearby", "touch_axis", "facing", "player_flip", "mobile_confirmed_target_id"])
		world["visible"] = shell.world_frame.is_visible_in_tree()
		world["rect"] = _rect(shell.world_view.get_global_rect())
		world["renderSize"] = _json_value(shell.world_viewport.size)
		if world.scene_id == "library_interior" and shell.world.library_layers != null:
			var layers: RefCounted = shell.world.library_layers
			world["librarySeat"] = {"id":layers.local_chair, "settled":layers.chair_age >= layers.SIT_SECONDS}
		var actor:Dictionary=shell.world.player_visual()
		if actor.has("frame_count"):
			world["actorAnimation"]={"family":actor.animation,"frame":actor.motion_frame,"direction":actor.direction,"mirrored":actor.flip_h,"cycleMs":actor.cycle_ms,"frames":actor.frame_count}
		if is_instance_valid(shell.world.selected_overlay):
			var overlay:Control=shell.world.selected_overlay
			world["chrome"]={"taskColumnVisible":overlay.task.is_visible_in_tree(),"modeLabelVisible":overlay.mode.is_visible_in_tree(),"interactionRect":_rect(overlay.plaque.get_global_rect())}
		if shell.world.has_method("background_plate_snapshot"): world["backgroundPlate"] = _json_value(shell.world.background_plate_snapshot())
		if shell.world.has_method("interior_door_snapshot"): world["interiorDoor"] = _json_value(shell.world.interior_door_snapshot())
		if shell.world.has_method("mobile_control_metrics") and world.get("mobile_exploration",false):
			world["touchControls"] = _json_value(shell.world.mobile_control_metrics())
		world["input"] = _world_input_observation()
	world["acceptedTheaterExits"] = _accepted_theater_exits
	var effect: Dictionary={}
	if is_instance_valid(shell.world_effect):
		effect=_properties(shell.world_effect,["phase","elapsed_ms","finished","was_cancelled"])
		effect["script"]=shell.world_effect.get_script().resource_path
		effect["blocksInput"]=shell.world_effect.get_meta("blocks_input",false)
	world["worldEffect"]=effect
	var save_digest := _current_save_digest()
	var content: Dictionary = shell.get_node("/root/WebContent").read_snapshot()
	var library_story: Dictionary = {}
	if is_instance_valid(shell.library_story_host) and shell.library_story_host.current!=null:
		library_story=shell.library_story_host.current.snapshot()
	var landscape_preferred: bool=shell.mobile_surface_prefers_landscape()
	var phone_portrait: bool=not landscape_preferred and (is_instance_valid(shell.active_game) or (is_instance_valid(shell.phone) and shell.phone.is_visible_in_tree()))
	if content.get("retryVisible", false): controls.append({"name": "RetryRequiredContent", "text": "重试", "type": "Button", "rect": content.retryRect, "disabled": false})
	return {"sampleFrame": Engine.get_process_frames(), "engine": "Godot", "version": Engine.get_version_info().string, "web": OS.has_feature("web"), "documentHidden": _document_hidden, "documentFocused": _document_focused, "platformPaused": _suspended, "awaitingResume": false, "content": content, "savePersistence": read_save_persistence(), "persistentStorageAvailable": OS.is_userfs_persistent(), "state": state.d.duplicate(true), "visibleControls": controls, "activeGame": game, "activity":game.get("activity",{}), "world": world, "libraryStory": library_story, "presentation":{"landscapePreferred":landscape_preferred, "portraitRequired":phone_portrait, "rotation":shell.mobile_surface_rotation, "surfaceSize":_json_value(shell.size)}, "phoneRect": _rect(shell.phone.get_global_rect()) if is_instance_valid(shell.phone) else {}, "viewport": _rect(shell.get_viewport_rect()), "audio": audio, "video": video, "saveDigest": save_digest, "developerToolsAvailable": state.developer_tools_available()}

func _exit_tree() -> void:
	if _owns_tree_pause and is_inside_tree():TreePauseLease.release(get_tree(),self)
	_owns_tree_pause=false
	if is_inside_tree():PauseOverlay.set_environment_blocked(get_tree(),false)
	if _browser != null: _browser.dispose()
	_browser = null
	_file_callback = null
	_visibility_callback = null
	_touch_cancel_callback = null
	_persistence_host = null
	_save_callback = null
	_save_token += 1
	_save_pending = false
