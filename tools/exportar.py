"""Exporta a cena local no Blender. Nunca grava sobre o .blend original."""
import bpy, gzip, runpy
from pathlib import Path
s=bpy.context.scene
s.frame_set(1)
runpy.run_path(str(Path(__file__).with_name('placa.py')))
folders=[c for c in bpy.data.collections if c.name[:2].isdigit()]
groups=[o for c in folders for o in c.objects if o.type=='EMPTY']
def web(p):return [round(float(a),6) for a in (p.x,p.z,-p.y)]
keys=[1,65,145,195,240,285,330,481]
moves={o:[] for o in groups}
for f in keys:
 s.frame_set(f)
 for o in groups:moves[o].extend(web(o.location))
for o in groups:
 q=o.rotation_euler.to_quaternion()
 o['gname']=o.name.lstrip('› ')
 o['cat']=int(o.users_collection[0].name[:2])
 o['pose']=moves[o]
 o['turn']=[q.x,q.z,-q.y,q.w]
s.frame_set(1)
for o in list(s.objects):
 if o not in groups and not o.parent in groups:
  bpy.data.objects.remove(o,do_unlink=True)
  continue
 if o.parent:
  o['part']=o.name
  if o.type=='CURVE':o.data.bevel_resolution=1;o.data.resolution_u=6
  if o.type=='FONT':o.data.resolution_u=5
  for mod in o.modifiers:
   if mod.type=='BEVEL':mod.segments=min(mod.segments,2)
   if mod.type=='SUBSURF':mod.levels=1
for m in bpy.data.materials:
 if not m.node_tree:continue
 b=next((k for k in m.node_tree.nodes if k.type=='BSDF_PRINCIPLED'),None)
 if b:
  m.metallic=b.inputs['Metallic'].default_value
  m.roughness=b.inputs['Roughness'].default_value
  m.use_nodes=False
bpy.context.view_layer.update()
out=Path(__file__).resolve().parents[1]/'docs'/'xlx.glb'
print('GRUPOS',len(groups),len(s.objects),flush=True)
result = bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_apply=True,export_animations=False,export_extras=True,export_texcoords=False,export_normals=True,export_yup=True,export_skins=False,export_morph=False)
assert 'FINISHED' in result
out.with_suffix('.glb.gz').write_bytes(gzip.compress(out.read_bytes(),compresslevel=5,mtime=0))

