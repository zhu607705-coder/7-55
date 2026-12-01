extends Control
const DeviceProfile=preload("res://scripts/device_profile.gd")
const SharedPauseOverlay = preload("res://scripts/ui/native_pause_overlay.gd")
var shared_pause_overlay
signal finished(result: Dictionary)
signal cancelled
signal presentation_requested(id: String, payload: Dictionary)
const Model=preload("res://scripts/games/canteen_defense_model.gd")
const DefenseEffects=preload("res://scripts/presentation/c3_defense_effects.gd")
const PaperArt=preload("res://scripts/presentation/c3_paper_art.gd")
const PickupTimeline=preload("res://scripts/presentation/c3_pickup_timeline.gd")
const PickupView=preload("res://scripts/presentation/c3_pickup_view.gd")
const MAP_SIZE=Vector2(1672,941)
const MAP_SCALE: float=0.56525
const MAP_OFFSET=Vector2(480,270)-MAP_SIZE*MAP_SCALE/2
var defense_effects: RefCounted=DefenseEffects.new()
var config: Dictionary={}
var model: RefCounted
var running: bool=false
var paused: bool=false
var _lifecycle_suspended:=false
var _playback_suspended:=false
var _skip_lifecycle_frame:=false
var sent: bool=false
var accumulator: float=0
var retry_wait: float=0
var finish_wait: float=0
var dash_requested: bool=false
var pointer_down: bool=false
var pointer_target: Vector2=Vector2.ZERO
var touch_id: int=-1
var touch_direction: Vector2=Vector2.ZERO
var held: Dictionary={}
var background: Texture2D
var push_sheet: Texture2D
var font: Font
var title: Label
var timer: Label
var hint: Label
var start_button: Button
var pause_button: Button
var dash_button: Button
var retry_button: Button
var exit_button: Button
var compact_layout: bool=false
var portrait_layout: bool=false
var board_view: Control
var overview: Control
var overview_label: Label
var board_label: Label
var stick_center:=Vector2(98,450)
var touch_buttons: Dictionary={}
var touch_controls := DeviceProfile.uses_touch_controls()
var occlusions: Array=[]
var _audio_started: bool=false
var _pickup_active: bool=false
var _pickup_elapsed: float=0
var _pickup_beat: int=0
var pickup_view:RefCounted
var canteen_scene:Node2D
var _pickup_source_layers:RefCounted
var _pickup_source_player:=Vector2(790,260)
var _pickup_source_camera:=Vector2(790,260)
var _pickup_source_zoom:=1.0
const PICKUP_CUES: Array=PickupTimeline.CUES

## Main calls this before setup. Keep live native furniture through the handoff;
## a separate actor snapshot survives the controller's accepted phase change.
func configure_canteen_scene(scene:Node2D,layers:RefCounted,player:Vector2,camera:Vector2,zoom:float)->void:
	canteen_scene=scene;_pickup_source_layers=layers
	_pickup_source_player=player;_pickup_source_camera=camera;_pickup_source_zoom=zoom
	if _pickup_active:_prepare_pickup_view()

func _prepare_pickup_view()->void:
	var state:Dictionary={}
	if is_instance_valid(canteen_scene):state=canteen_scene.state
	elif has_node("/root/State"):state=get_node("/root/State").d
	pickup_view=PickupView.new()
	pickup_view.configure(canteen_scene,_pickup_source_layers,state,_pickup_source_player,_pickup_source_camera,_pickup_source_zoom)

func pickup_pose()->Dictionary:
	return pickup_view.pose(_pickup_elapsed) if pickup_view!=null else PickupTimeline.sample(_pickup_elapsed)



func _ready() -> void:
	shared_pause_overlay = SharedPauseOverlay.mount(self, _resume_shared_pause)
	mouse_filter=Control.MOUSE_FILTER_STOP
	clip_contents=true
	background=load("res://assets/rpg/interiors/canteen_interior.png")
	push_sheet=load("res://assets/rpg/player/player_push_cart_sheet.png")
	font=preload("res://scripts/ui/native_typography.gd").body_font()
	title=_label(Vector2(25,13),Vector2(500,32),23)
	title.text="食堂 · 守住出口"
	timer=_label(Vector2(25,49),Vector2(750,32),18)
	timer.clip_text=true
	hint=_label(Vector2(217,488),Vector2(526,46),16)
	hint.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	hint.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	pause_button=_button("暂停",Rect2(702,14,76,38),func(): toggle_pause())
	retry_button=_button("重试",Rect2(785,14,76,38),func(): restart())
	exit_button=_button("退出",Rect2(868,14,76,38),func():
		if not sent: cancelled.emit()
	)
	start_button=_button("开始拦截",Rect2(384,299,192,52),func(): begin())
	dash_button=_button("冲刺 · 空格",Rect2(793,445,141,68),func(): dash_requested=true)
	for row: int in range(3):
		for x: int in [227,376,525,675,831,985,1144]:
			var y: int=[361,470,579][row]
			occlusions.append({"rect":Rect2(x-49,y-50,98,100),"sort_y":y+50})
	for r: Rect2 in [Rect2(1344,253,274,154),Rect2(1260,425,368,160),Rect2(1258,620,371,141),Rect2(51,682,418,164),Rect2(542,688,545,188),Rect2(1252,760,53,174),Rect2(1393,760,250,174)]:
		occlusions.append({"rect":r,"sort_y":r.end.y})
	board_view=load("res://scripts/games/canteen_defense_view.gd").new()
	board_view.host=self
	add_child(board_view); move_child(board_view,0)
	overview=load("res://scripts/games/canteen_defense_view.gd").new()
	overview.host=self; overview.is_overview=true
	add_child(overview); move_child(overview,0)
	overview_label=_label(Vector2.ZERO,Vector2.ZERO,14)
	overview_label.text="全景"
	board_label=_label(Vector2.ZERO,Vector2.ZERO,14)
	board_label.text="推车近景"
	board_view.hide(); overview.hide(); overview_label.hide(); board_label.hide()
	if not config.is_empty(): reset_model()

func setup(parameters: Dictionary) -> void:
	config=parameters.duplicate(true)
	if is_node_ready(): reset_model()

func _reset_defense_effects() -> void:
	var reduced: bool=bool(config.get("reduced_motion",false))
	if not config.has("reduced_motion") and has_node("/root/State"):
		reduced=bool(get_node("/root/State").d.get("native",{}).get("settings",{}).get("reduced_motion",false))
	defense_effects.reset(reduced)

func reset_model() -> void:
	_reset_defense_effects()
	_audio_started=false
	model=Model.new()
	model.configure(str(config.get("seed",config.get("session_id","native-defense"))))
	running=false
	paused=false
	sent=false
	accumulator=0
	retry_wait=0
	finish_wait=0
	clear_input()
	start_button.text="开始拦截"
	start_button.show()
	_pickup_active=bool(config.get("source_pickup_prelude",false)); _pickup_elapsed=0; _pickup_beat=0
	if _pickup_active:
		_prepare_pickup_view()
		start_button.hide(); _pickup_tick(0)
	refresh()

func _label(position_value: Vector2, dimensions: Vector2, size_value: int) -> Label:
	var label: Label=Label.new()
	label.position=position_value
	label.size=dimensions
	label.mouse_filter=Control.MOUSE_FILTER_IGNORE
	label.add_theme_color_override("font_color",Color("fff5d7"))
	label.add_theme_font_size_override("font_size",size_value)
	add_child(label)
	return label

func _button(text: String, rect: Rect2, callback: Callable) -> Button:
	var button: Button=Button.new()
	button.text=text
	button.position=rect.position
	button.size=rect.size
	button.pressed.connect(callback)
	add_child(button)
	return button

func clear_input() -> void:
	held.clear()
	touch_buttons.clear()
	dash_requested=false
	pointer_down=false
	touch_id=-1
	touch_direction=Vector2.ZERO

func begin() -> void:
	if not model: return
	if paused:
		toggle_pause()
		return
	if _pickup_active: return
	clear_input()
	if model.status=="lost": restart()
	paused=false
	running=true
	if not _audio_started:
		_audio_started=true
		presentation_requested.emit("canteen_defense_started",{})
	start_button.hide()
	refresh()

func restart() -> void:
	if not model or sent or _pickup_active: return
	var audio_started:=_audio_started
	if paused: toggle_pause()
	# Source retries keep RNG continuity. Every abandoned/failed input trace is retained.
	if model.status=="running" and model.tick>0:
		# A voluntary restart can be recorded too, but does not count as a failed story attempt.
		reset_model()
		_audio_started=audio_started
	else:
		model.restart_attempt()
		_reset_defense_effects()
		clear_input()
		accumulator=0
		retry_wait=0
		running=true
		paused=false
		start_button.hide()
	refresh()

func supports_player_pause() -> bool:
	return model!=null and running and not sent and not _pickup_active and model.status=="running"

func _sync_playback_suspension() -> void:
	var blocked:=paused or _lifecycle_suspended
	if blocked==_playback_suspended:return
	_playback_suspended=blocked
	presentation_requested.emit("native_activity_paused" if blocked else "native_activity_resumed",{"prefixes":["canteen_defense_","canteen_pickup_","canteen_paper_package_","canteen_paper_burst_","canteen_paper_camera_"]})

func toggle_pause() -> void:
	if not supports_player_pause() and not paused: return
	paused=not paused
	_sync_playback_suspension()
	clear_input()
	start_button.text="继续拦截"
	start_button.visible=false
	refresh()

func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_FOCUS_OUT,NOTIFICATION_WM_WINDOW_FOCUS_OUT]:
		_lifecycle_suspended=true
		clear_input()
		if supports_player_pause() and not paused:toggle_pause()
		_sync_playback_suspension()
	elif what in [NOTIFICATION_APPLICATION_FOCUS_IN,NOTIFICATION_WM_WINDOW_FOCUS_IN]:
		if _lifecycle_suspended:_skip_lifecycle_frame=true
		_lifecycle_suspended=false;_sync_playback_suspension()

func _input(event: InputEvent) -> void:
	if is_instance_valid(shared_pause_overlay) and shared_pause_overlay.is_open(): return
	if not visible or not model: return
	var had_touch_controls := touch_controls
	touch_controls = DeviceProfile.touch_controls_after(touch_controls, event)
	if had_touch_controls != touch_controls:
		touch_id=-1; touch_direction=Vector2.ZERO
		refresh()
	if event is InputEventKey and not event.echo:
		var code: int=event.physical_keycode
		if code in [KEY_ESCAPE,KEY_P] and event.pressed:
			toggle_pause()
			get_viewport().set_input_as_handled()
			return
		if code==KEY_ENTER and event.pressed and (not running or paused):
			begin()
			get_viewport().set_input_as_handled()
			return
		if code in [KEY_A,KEY_D,KEY_W,KEY_S,KEY_LEFT,KEY_RIGHT,KEY_UP,KEY_DOWN,KEY_SPACE]:
			if event.pressed: held[code]=true
			else: held.erase(code)
			if code==KEY_SPACE and event.pressed and running and not paused: dash_requested=true
			get_viewport().set_input_as_handled()
	if event is InputEventScreenTouch:
		var point: Vector2=get_global_transform_with_canvas().affine_inverse()*event.position
		if event.pressed:
			for button: Button in [start_button,pause_button,retry_button,exit_button,dash_button]:
				if button.visible and not button.disabled and button.get_rect().has_point(point):
					touch_buttons[event.index]=button
					if button==dash_button: dash_requested=running and not paused
					get_viewport().set_input_as_handled(); return
			if had_touch_controls and touch_controls and event.device!=InputEvent.DEVICE_ID_EMULATION and running and not paused and model.status=="running" and point.distance_to(stick_center)<72 and touch_id<0:
				touch_id=event.index
				touch_direction=(point-stick_center).limit_length(55)/55
				get_viewport().set_input_as_handled()
		else:
			if event.index==touch_id:
				touch_id=-1; touch_direction=Vector2.ZERO
				get_viewport().set_input_as_handled()
			if touch_buttons.has(event.index):
				var button: Button=touch_buttons[event.index]
				touch_buttons.erase(event.index)
				get_viewport().set_input_as_handled()
				if not event.canceled and is_instance_valid(button) and button.visible and button.get_rect().has_point(point) and button!=dash_button:
					button.pressed.emit()
	if event is InputEventScreenDrag and event.index==touch_id:
		var point: Vector2=get_global_transform_with_canvas().affine_inverse()*event.position
		touch_direction=(point-stick_center).limit_length(55)/55
		get_viewport().set_input_as_handled()
	# A mouse release outside this Control must also release movement.
	if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT and not event.pressed:
		pointer_down=false

func _gui_input(event: InputEvent) -> void:
	if is_instance_valid(shared_pause_overlay) and shared_pause_overlay.is_open(): return
	if not running or paused or not model or model.status!="running": return
	if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT and event.device!=-1 and event.pressed:
		var target:=_pointer_source(event.position)
		pointer_down=target.is_finite()
		if pointer_down: pointer_target=target
	if event is InputEventMouseMotion and pointer_down:
		var target:=_pointer_source(event.position)
		if target.is_finite(): pointer_target=target

func _pointer_source(point: Vector2) -> Vector2:
	if not compact_layout: return (point-MAP_OFFSET)/MAP_SCALE
	if not board_view.get_rect().has_point(point): return Vector2.INF
	var view:=board_metrics(board_view,false)
	return (point-board_view.position-view.offset)/view.zoom

func _process(delta: float) -> void:
	_sync_shared_pause()
	if _lifecycle_suspended:return
	if _skip_lifecycle_frame:_skip_lifecycle_frame=false;return
	if _pickup_active:
		if not paused: _pickup_tick(minf(delta,.1)*1000)
		queue_redraw(); return
	if not model: return
	if sent:
		# A final-tick contact remains visible through the existing victory hold.
		# Only presentation advances; the accepted model/proof stays terminal.
		if paused: return
		defense_effects.advance(minf(delta,.1)*1000)
		finish_wait-=delta
		refresh()
		if finish_wait<=0:
			var result: Dictionary=model.result()
			result.session_id=config.get("session_id","")
			sent=false
			finished.emit(result)
			set_process(false)
		return
	if running and not paused:
		if model.status=="lost":
			defense_effects.advance(minf(delta,.1)*1000)
			retry_wait-=delta
			if retry_wait<=0: restart()
		else:
			accumulator+=minf(delta,0.1)
			while accumulator>=Model.DT and model.status=="running":
				accumulator-=Model.DT
				var axis: Vector2=Vector2(float(held.has(KEY_D) or held.has(KEY_RIGHT))-float(held.has(KEY_A) or held.has(KEY_LEFT)),float(held.has(KEY_S) or held.has(KEY_DOWN))-float(held.has(KEY_W) or held.has(KEY_UP)))+touch_direction
				if axis.length_squared()==0 and pointer_down:
					var gap: Vector2=pointer_target-(model.player+Model.BODY_CENTER)
					if gap.length()>5: axis=gap.normalized()
				axis=axis.limit_length(1)
				defense_effects.advance(Model.DT*1000)
				model.step({"x":axis.x,"y":axis.y,"dash":dash_requested})
				defense_effects.observe(model)
				dash_requested=false
			if model.status=="lost":
				retry_wait=1.15
				clear_input()
			elif model.status=="won":
				sent=true
				finish_wait=0.85
				clear_input()
	refresh()

func refresh() -> void:
	_sync_playback_suspension()
	_sync_shared_pause()
	if not model or not is_instance_valid(timer): return
	timer.text="守住出口  %02d 秒     拦回 %d 次     %s"%[int(ceil(maxf(0,60000-model.elapsed_ms)/1000)),model.turnarounds,"冲刺就绪" if model.dash_cooldown<=0 else "冲刺冷却 %.1fs"%(model.dash_cooldown/1000)]
	if compact_layout:
		timer.text="剩余 %02d 秒  ·  拦回 %d 次%s%s"%[int(ceil(maxf(0,60000-model.elapsed_ms)/1000)),model.turnarounds,"\n" if portrait_layout else "  ·  ","冲刺就绪" if model.dash_cooldown<=0 else "冲刺冷却 %.1fs"%(model.dash_cooldown/1000)]
	pause_button.text="继续" if paused else "暂停"
	dash_button.visible=running and not paused and model.status=="running"
	hint.text="左摇杆移动 · 右侧冲刺" if touch_controls else "WASD / 方向键移动 · 空格冲刺\n也可以用鼠标按住地面移动"
	if model.status=="lost": hint.text="纸条从%s溜走了。准备重新拦截"%{"northwest":"左上门","south_gap":"左中下通道","southeast":"右下门"}[model.failure_exit]
	if sent: hint.text="" # Authored victory dialogue belongs to the scene queue after this beat.
	if paused: hint.text=""
	var subtitle:=pickup_subtitle()
	if _pickup_active:
		title.text="食堂 · 取餐窗口"
		timer.text=""
		hint.text=subtitle if not subtitle.is_empty() else ""
		dash_button.hide();retry_button.disabled=true
	else:
		title.text="食堂 · 守住出口";retry_button.disabled=false
	if not subtitle.is_empty(): hint.text=subtitle
	queue_redraw()
	if is_instance_valid(board_view): board_view.queue_redraw(); overview.queue_redraw()
	_sync_shared_pause()

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,size if compact_layout else Vector2(960,540)),Color("111d25"))
	if not model or not background: return
	if _pickup_active and not compact_layout:
		_draw_pickup(self,Rect2(0,0,960,540))
		draw_rect(Rect2(0,0,960,60),Color(.035,.06,.08,.75))
		if not hint.text.is_empty():draw_rect(Rect2(211,482,538,58),Color(.035,.06,.08,.85))
		return
	if compact_layout:
		_draw_compact_controls()
		return
	_draw_board(self,MAP_OFFSET,MAP_SCALE)
	draw_set_transform(Vector2.ZERO)
	draw_rect(Rect2(0,0,960,88),Color(0.035,0.06,0.08,0.93))
	draw_rect(Rect2(211,482,538,58),Color(0.035,0.06,0.08,0.85))
	if touch_controls and running and not paused and model.status=="running":
		draw_circle(Vector2(98,450),66,Color(0.025,0.07,0.09,0.7))
		draw_arc(Vector2(98,450),56,0,TAU,40,Color(0.65,0.89,0.9,0.65),2)
		draw_circle(Vector2(98,450)+touch_direction*40,20,Color(0.73,0.9,0.9,0.8))
	if (not running or sent) and not paused:
		draw_rect(Rect2(255,171,450,201),Color(0.03,0.08,0.1,0.96))
		if font:
			draw_string(font,Vector2(279,215),"守住了！" if sent else "别让纸条钻出食堂",HORIZONTAL_ALIGNMENT_CENTER,402,27,Color("fff4c9"))
			draw_string(font,Vector2(270,263),"推车碰到纸条，它就会改换出口",HORIZONTAL_ALIGNMENT_CENTER,420,19,Color("94e0e3"))

func _draw_board(canvas: CanvasItem,offset: Vector2,zoom: float,viewport: Vector2=Vector2(960,540)) -> void:
	offset+=defense_effects.camera_offset(viewport,zoom)
	canvas.draw_set_transform(offset,0,Vector2.ONE*zoom)
	var native_room:=is_instance_valid(canteen_scene)
	var foot:float=model.body_at(model.player).end.y
	if native_room:canteen_scene.paint_defense(canvas,false,foot)
	else:canvas.draw_texture_rect(background,Rect2(Vector2.ZERO,MAP_SIZE),false)
	defense_effects.draw(canvas)
	var row: int=2
	var origin: Vector2=Vector2(0.5,0.27)
	if absf(model.facing.x)>absf(model.facing.y):
		row=1 if model.facing.x<0 else 3
		origin=Vector2(0.63,0.32) if row==1 else Vector2(0.39,0.32)
	elif model.facing.y>0:
		row=0
		origin.y=0.26
	canvas.draw_texture_rect_region(push_sheet,Rect2(model.player-origin*94.2,Vector2(94.2,94.2)),Rect2(model.push_frame*314,row*314,314,314))
	if native_room:canteen_scene.paint_defense(canvas,true,foot)
	else:
		for crop: Dictionary in occlusions:
			if foot<crop.sort_y: canvas.draw_texture_rect_region(background,crop.rect,crop.rect)
	_draw_paper(canvas,Transform2D(0,Vector2.ONE*zoom,0,offset))
	canvas.draw_set_transform(Vector2.ZERO)

func _draw_paper(canvas: CanvasItem,board_transform: Transform2D) -> void:
	# Reuse both folded-leg kicks, recovery lift, shadow, creases and face.
	# The model owns the four-frame clock, heading and 34px collision recoil.
	PaperArt.draw(canvas,model.paper,1.16,model.paper_angle,model.paper_frame,1.0,model.paper_flip,board_transform)

func _draw_pickup(canvas:CanvasItem,viewport:Rect2)->void:
	if pickup_view!=null:pickup_view.draw(canvas,viewport,pickup_pose())
	# SharedPauseOverlay owns the paused presentation.


func _exit_tree() -> void:
	defense_effects.reset()
	presentation_requested.emit("native_activity_closed",{"prefixes":["canteen_defense_","canteen_pickup_","canteen_paper_package_","canteen_paper_burst_","canteen_paper_camera_"]})

## Only presentation uses device pixels. Simulation always stays in source pixels.
func configure_activity_layout(available: Vector2,compact: bool) -> void:
	var next_size:=available if compact else Vector2(960,540)
	if compact_layout!=compact or size!=next_size: clear_input()
	compact_layout=compact
	portrait_layout=compact and available.y>available.x
	custom_minimum_size=Vector2.ZERO if compact else Vector2(960,540)
	size=next_size
	scale=Vector2.ONE if compact else Vector2.ONE*minf((available.x-20)/960,(available.y-20)/540)
	position=Vector2.ZERO if compact else (available-Vector2(960,540)*scale)/2
	board_view.visible=compact
	overview.visible=portrait_layout
	overview_label.visible=portrait_layout
	board_label.visible=portrait_layout
	for button: Button in [start_button,pause_button,retry_button,exit_button,dash_button]:
		if compact: button.add_theme_font_size_override("font_size",16)
		else: button.remove_theme_font_size_override("font_size")
	if not compact:
		_place(title,Rect2(25,13,500,32)); title.add_theme_font_size_override("font_size",23)
		_place(timer,Rect2(25,49,750,32)); timer.add_theme_font_size_override("font_size",18)
		_place(hint,Rect2(217,488,526,46)); hint.add_theme_font_size_override("font_size",16)
		_place(pause_button,Rect2(702,14,76,38)); _place(retry_button,Rect2(785,14,76,38)); _place(exit_button,Rect2(868,14,76,38))
		_place(start_button,Rect2(384,299,192,52)); _place(dash_button,Rect2(793,445,141,68))
		stick_center=Vector2(98,450); dash_button.text="冲刺 · 空格"
	else:
		title.add_theme_font_size_override("font_size",22 if portrait_layout else 20)
		timer.add_theme_font_size_override("font_size",16)
		hint.add_theme_font_size_override("font_size",14)
		dash_button.text="冲刺"
		if portrait_layout:
			_place(title,Rect2(12,8,size.x-24,30))
			var width: float=(size.x-40)/3
			_place(pause_button,Rect2(12,44,width,44)); _place(retry_button,Rect2(20+width,44,width,44)); _place(exit_button,Rect2(28+width*2,44,width,44))
			_place(timer,Rect2(12,94,size.x-24,46))
			_place(overview_label,Rect2(12,151,size.x-24,22))
			_place(overview,Rect2(12,175,size.x-24,(size.x-24)*MAP_SIZE.y/MAP_SIZE.x))
			_place(board_label,Rect2(12,overview.get_rect().end.y+4,size.x-24,20))
			var view_top:=overview.get_rect().end.y+28
			_place(board_view,Rect2(12,view_top,size.x-24,maxf(100,size.y-154-view_top)))
			stick_center=Vector2(88,size.y-79)
			_place(dash_button,Rect2(size.x-150,size.y-130,132,64))
			_place(hint,Rect2(172,size.y-58,size.x-184,53))
		else:
			_place(title,Rect2(12,8,size.x-264,30))
			_place(timer,Rect2(12,42,size.x-24,26))
			_place(pause_button,Rect2(size.x-240,8,68,44)); _place(retry_button,Rect2(size.x-164,8,68,44)); _place(exit_button,Rect2(size.x-88,8,76,44))
			_place(board_view,Rect2(148,76,size.x-296,size.y-88))
			stick_center=Vector2(74,clampf(size.y*.61,154,size.y-76))
			_place(dash_button,Rect2(size.x-138,stick_center.y-32,124,64))
			_place(hint,Rect2(size.x-138,stick_center.y+42,124,82))
		_place(start_button,Rect2(board_view.position+Vector2((board_view.size.x-192)/2,board_view.size.y/2+40),Vector2(192,52)))
	if _pickup_active and compact:
		overview.hide();overview_label.hide();board_label.hide()
		_place(board_view,Rect2(0,92 if portrait_layout else 62,size.x,size.y-(156 if portrait_layout else 116)))
		_place(hint,Rect2(14,size.y-57,size.x-28,48))
		_place(start_button,Rect2(size.x/2-96,size.y/2+20,192,44))
	refresh()

func _place(control: Control,rect: Rect2) -> void:
	control.position=rect.position; control.size=rect.size

func board_metrics(view: Control,is_overview: bool) -> Dictionary:
	var zoom: float=minf(view.size.x/MAP_SIZE.x,view.size.y/MAP_SIZE.y)
	var center:=MAP_SIZE/2
	if portrait_layout and not is_overview:
		zoom=.68
		var half:=view.size/(2*zoom)
		center=Vector2(clampf(model.player.x,half.x,MAP_SIZE.x-half.x),clampf(model.player.y,half.y,MAP_SIZE.y-half.y))
	return {"zoom":zoom,"offset":view.size/2-center*zoom,"source":Rect2(center-view.size/(2*zoom),view.size/zoom)}

func _draw_compact_controls() -> void:
	if touch_controls and running and not paused and model.status=="running":
		draw_circle(stick_center,66,Color(0.025,0.07,0.09,.95))
		draw_arc(stick_center,56,0,TAU,40,Color(.65,.89,.9,.8),2)
		draw_circle(stick_center+touch_direction*40,22,Color(.73,.9,.9,.9))

func draw_board_view(view: Control,is_overview: bool) -> void:
	if not model or not background: return
	if _pickup_active:
		_draw_pickup(view,Rect2(Vector2.ZERO,view.size));return
	var metrics:=board_metrics(view,is_overview)
	_draw_board(view,metrics.offset,metrics.zoom,view.size)
	if is_overview:
		# The whole authored room remains visible. This rectangle only locates
		# the close view; it exposes no future route, state or story information.
		var close_view:=board_metrics(board_view,false)
		metrics.offset+=defense_effects.camera_offset(view.size,metrics.zoom)
		view.draw_rect(Rect2(close_view.source.position*metrics.zoom+metrics.offset,close_view.source.size*metrics.zoom),Color(.8,.95,1,.85),false,1.5)
		view.draw_circle(model.player*metrics.zoom+metrics.offset,5,Color(.4,.85,1,.9),false,1.5)
		view.draw_circle(model.paper*metrics.zoom+metrics.offset,5,Color(1,.95,.75,.9),false,1.5)
	elif (not running or sent) and not paused:
		var area:=Rect2(6,maxf(0,view.size.y/2-66),view.size.x-12,164)
		view.draw_rect(area,Color(.03,.08,.1,.96))
		if font:
			view.draw_string(font,Vector2(area.position.x+6,area.position.y+34),"守住了！" if sent else "别让纸条钻出食堂",HORIZONTAL_ALIGNMENT_CENTER,area.size.x-12,20,Color("fff4c9"))
			view.draw_string(font,Vector2(area.position.x+6,area.position.y+66),"推车碰到纸条，它就会改换出口",HORIZONTAL_ALIGNMENT_CENTER,area.size.x-12,16,Color("94e0e3"))

func owns_pickup_subtitle(text: String) -> bool:
	return _pickup_active and text in ["玩家：纸包鸡……飞了？！","系统：包装纸被纸条策反了！"]

func pickup_subtitle() -> String:
	return str(pickup_pose().subtitle) if _pickup_active else ""

func _pickup_tick(milliseconds: float) -> void:
	var before: float=_pickup_elapsed; _pickup_elapsed+=milliseconds
	while _pickup_beat<PICKUP_CUES.size() and float(PICKUP_CUES[_pickup_beat][0])<=_pickup_elapsed:
		presentation_requested.emit(str(PICKUP_CUES[_pickup_beat][1]),{})
		_pickup_beat+=1
	if before<9580 and _pickup_elapsed>=9580:
		hint.text="玩家：纸包鸡……飞了？！"
		presentation_requested.emit("native_story_subtitle",{"text":"玩家：纸包鸡……飞了？！","durationMs":780,"tone":"player"})
	if before<10480 and _pickup_elapsed>=10480:
		hint.text="系统：包装纸被纸条策反了！"
		presentation_requested.emit("native_story_subtitle",{"text":"系统：包装纸被纸条策反了！","durationMs":780,"tone":"system"})
	if _pickup_elapsed>=PickupTimeline.DURATION_MS:
		_pickup_active=false
		config["source_pickup_prelude"]=false
		# Restore the ordinary split/close layout before enabling simulation.
		if compact_layout:configure_activity_layout(size,true)
		begin()
	refresh()

func _sync_shared_pause() -> void:
	if not is_instance_valid(shared_pause_overlay): return
	var pause_actions: Array[Dictionary] = []
	for button in [retry_button,exit_button]:
		if is_instance_valid(button) and button.visible:
			pause_actions.append({"text":button.text,"callback":_activate_pause_action.bind(button),"disabled":button.disabled})
	shared_pause_overlay.set_actions(pause_actions)
	shared_pause_overlay.present(is_visible_in_tree() and paused and supports_player_pause())
	pause_button.visible = supports_player_pause() and not paused
	if paused: start_button.hide()

func _resume_shared_pause() -> void:
	# A repeat activation must never toggle back to pause or restart a run.
	if not (paused): return
	toggle_pause()
	_sync_shared_pause()

func _activate_pause_action(button: Button) -> void:
	# Reuse the authored signal, including its existing confirmation flow.
	if not is_instance_valid(button) or button.disabled or not button.visible: return
	button.pressed.emit()
	if is_inside_tree(): _sync_shared_pause()
