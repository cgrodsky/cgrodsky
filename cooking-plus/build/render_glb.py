import bpy, sys, math
from mathutils import Vector
argv=sys.argv[sys.argv.index("--")+1:]
GLB=argv[0]; OUTBASE=argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
scene=bpy.context.scene

mins=Vector((1e9,1e9,1e9)); maxs=Vector((-1e9,-1e9,-1e9))
for o in scene.objects:
    if o.type=='MESH':
        for corner in o.bound_box:
            w=o.matrix_world @ Vector(corner)
            for i in range(3):
                mins[i]=min(mins[i],w[i]); maxs[i]=max(maxs[i],w[i])
center=(mins+maxs)/2.0; size=maxs-mins; maxd=max(size[0],size[1],size[2])

# target empty
tgt=bpy.data.objects.new("tgt",None); scene.collection.objects.link(tgt); tgt.location=center
# camera
cam_data=bpy.data.cameras.new("cam"); cam=bpy.data.objects.new("cam",cam_data); scene.collection.objects.link(cam)
scene.camera=cam
con=cam.constraints.new("TRACK_TO"); con.target=tgt; con.track_axis='TRACK_NEGATIVE_Z'; con.up_axis='UP_Y'
cam_data.lens=55

# sun + fill
sun_d=bpy.data.lights.new("sun","SUN"); sun_d.energy=4.0
sun=bpy.data.objects.new("sun",sun_d); scene.collection.objects.link(sun); sun.rotation_euler=(math.radians(55),math.radians(20),math.radians(40))
sun2_d=bpy.data.lights.new("sun2","SUN"); sun2_d.energy=1.6
sun2=bpy.data.objects.new("sun2",sun2_d); scene.collection.objects.link(sun2); sun2.rotation_euler=(math.radians(60),0,math.radians(220))
# world
scene.world=bpy.data.worlds.new("w"); scene.world.use_nodes=True
bg=scene.world.node_tree.nodes["Background"]; bg.inputs[0].default_value=(0.93,0.94,0.96,1); bg.inputs[1].default_value=0.8

scene.render.engine='CYCLES'
scene.cycles.samples=28
try: scene.cycles.device='CPU'
except: pass
scene.render.resolution_x=640; scene.render.resolution_y=840
scene.render.film_transparent=False
# closest texture interpolation for pixel look
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE': n.interpolation='Closest'

dist=maxd*2.3
angles=[("fr",45,28),("fl",135,28),("br",-45,30),("front",90,14)]
for name,az,elev in angles:
    a=math.radians(az); e=math.radians(elev)
    cam.location=center+Vector((math.cos(a)*math.cos(e), math.sin(a)*math.cos(e), math.sin(e)))*dist
    scene.render.filepath=f"{OUTBASE}_{name}.png"
    bpy.ops.render.render(write_still=True)
    print("rendered",name)
