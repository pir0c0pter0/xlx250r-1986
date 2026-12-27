"""Monta a placa de exposição ou substitui os dois campos da placa antiga."""
import bpy
from mathutils import Vector, Matrix

def placa_publica():
    dados = bpy.data
    grupo = dados.objects['› Para-lama traseiro']
    textos = [o for o in grupo.children if o.type == 'FONT']
    if textos:
        campos = [o for o in textos if len(o.data.body) in (3, 4)]
        assert sorted(len(o.data.body) for o in campos) == [3, 4]
        for o in campos:
            texto = 'XLX' if len(o.data.body) == 3 else '250R'
            o.data.body = o.data.name = texto
            o.name = 'Modelo ' + texto
    else:
        assert dados.objects.get('Porta-placa vazado')
        # Acompanhar a inclinação do suporte, no mesmo conjunto das letras.
        u = Vector((0,-1,0))
        v = Vector((.47,0,.883)).normalized()
        normal = u.cross(v)
        rot = Matrix((u,v,normal)).transposed().to_euler()
        centro = Vector((-1106,0,735)) - v*66 + normal*5
        def criar(nome, dado, material, x, y, d):
            o = dados.objects.new(nome, dado)
            grupo.users_collection[0].objects.link(o)
            o.parent = grupo
            o.location = (centro + u*x + v*y + normal*d)*.001
            o.rotation_euler = rot
            dado.materials.append(dados.materials[material])
            return o

        def chapa(nome, material, larg, alt, esp, y, d):
            me = dados.meshes.new(nome)
            me.from_pydata([(i*larg*.0005, j*alt*.0005, k*esp*.0005)
                for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]], [],
                [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
            o = criar(nome, me, material, 0, y, d)
            bevel = o.modifiers.new('Borda', 'BEVEL')
            bevel.width = esp*.00042
            bevel.segments = 2

        # Uma cena sem placa pode perder o material da faixa ao ser salva.
        azul = 'Azul royal • grafismo'
        if azul not in dados.materials:
            faixa = dados.materials.new(azul)
            faixa.use_nodes = True
            tinta = next(n for n in faixa.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            tinta.inputs['Base Color'].default_value = (0.008023193, 0.074213572, 0.644479692, 1)
            tinta.inputs['Metallic'].default_value = .26
            tinta.inputs['Roughness'].default_value = .22
            tinta.inputs['Coat Weight'].default_value = .33
        branco = 'Branco • esmalte'
        chapa('Borda branca', branco, 201, 173, 4, 0, 0)
        chapa('Placa de exposição', 'Borracha', 195, 167, 1, 0, 2.5)
        chapa('Faixa superior', azul, 194, 26, 1, 69, 3.5)
        for texto, x, y, tam in [('B R A S I L',0,69,16),('BR',-84,-68,13),
                                  ('XLX',0,27,88),('250R',0,-39,88)]:
            campo = tam == 88
            fonte = dados.curves.new(texto,'FONT')
            fonte.body = texto
            fonte.font = dados.fonts['JetBrains Mono Bold' if campo else 'DejaVu Sans Bold']
            fonte.size = tam*.001
            fonte.align_x = fonte.align_y = 'CENTER'
            fonte.extrude = .00006
            fonte.bevel_depth = .00002
            criar(('Modelo ' if campo else 'Inscrição • ') + texto,
                  fonte, branco, x, y, 4.35 if y == 69 else 3.35)
    assert sorted(o.data.body for o in grupo.children if o.type == 'FONT') == [
        '250R','B R A S I L','BR','XLX']

placa_publica()
