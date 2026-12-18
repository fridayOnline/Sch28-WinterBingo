"""Build the original, deliberately low-resolution seasonal board illustrations.
Run from the repository root with Pillow installed.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'public'/'board-art'
OUT.mkdir(parents=True,exist_ok=True)
W,H=80,68
SETS=[
 ['gift','tree','snowman','bell','green_gift','stocking','cane','star','mitten','mug','lantern'],
 ['snowman','bell','mitten','mug','flake','lantern','star','snowball','tree','stocking','cane'],
 ['kadomatsu','mochi','pochi','daruma','plum','fan','top','star','bell','lantern','snowman'],
]
PALETTES=[
 dict(dark='#18543b',light='#fdf5df',shade='#ead9bf',star='#fff3ca',ground='#f9e8cb',shadow='#b38c57',coat='#c62c2c',coat2='#8d2528',trim='#fff8e8',hat='#e34837'),
 dict(dark='#233f56',light='#f8fcff',shade='#c3d6e1',star='#f8fdff',ground='#eaf4f9',shadow='#809aa9',coat='#557e9a',coat2='#30556d',trim='#f9fbfd',hat='#e2af58'),
 dict(dark='#304c3e',light='#fff8ea',shade='#ead9b7',star='#fff4d2',ground='#f8ead1',shadow='#b79a6a',coat='#b72f33',coat2='#85262d',trim='#fff6e3',hat='#364c3d'),
]
def sprite(name,scale):
    im=Image.open(ROOT/'public'/'icons'/f'{name}.png').convert('RGBA')
    im=im.crop(im.getbbox())
    return im.resize((im.width*scale,im.height*scale),Image.Resampling.NEAREST)
def paste(im,obj,x,y,anchor='bl'):
    if anchor=='bc': x-=obj.width//2
    if anchor in ('bc','bl'): y-=obj.height
    im.alpha_composite(obj,(int(x),int(y)))
def r(d,box,color): d.rectangle(box,fill=color)
def character(mode,alternate=False):
    """Two-head-tall, 18 x 29 sprite with a stepped silhouette and shaded clothing."""
    p=PALETTES[mode]; im=Image.new('RGBA',(19,29)); d=ImageDraw.Draw(im)
    coat,shade,hat=p['coat'],p['coat2'],p['hat']
    if alternate:
        coat,shade=([('#31805c','#155139'),('#bd6851','#864136'),('#4f806a','#315340')][mode])
    skin='#f8cf9f';skinshade='#e6a77a';white=p['trim'];dark='#342c29'
    # boots and coat silhouette
    r(d,(4,25,8,28),dark);r(d,(11,25,15,28),dark)
    r(d,(4,23,14,25),shade);r(d,(3,16,15,24),shade);r(d,(4,16,13,23),coat)
    r(d,(1,17,3,21),coat);r(d,(15,17,17,21),coat)
    r(d,(1,21,3,23),skin);r(d,(15,21,17,23),skin)
    if mode==0:
        r(d,(3,23,15,24),white);r(d,(4,20,14,21),dark);r(d,(9,20,11,21),'#edbb60')
        # face, white beard, pointed hat
        r(d,(3,6,15,15),white);r(d,(5,7,13,12),skin);r(d,(13,8,14,12),skinshade)
        r(d,(6,9,6,10),dark);r(d,(11,9,11,10),dark);r(d,(8,12,10,13),skinshade)
        r(d,(5,14,13,16),white);r(d,(7,17,11,17),'#e8ded3')
        r(d,(4,2,14,6),hat);r(d,(6,0,11,2),coat);r(d,(3,4,15,6),coat)
        r(d,(2,6,15,7),white);r(d,(13,2,16,4),white)
    elif mode==1:
        r(d,(4,6,14,15),skin);r(d,(13,8,14,13),skinshade)
        r(d,(6,10,6,11),dark);r(d,(11,10,11,11),dark);r(d,(8,13,10,13),skinshade)
        r(d,(3,3,15,7),hat);r(d,(5,1,13,3),hat);r(d,(8,0,10,1),white)
        r(d,(2,7,16,8),coat);r(d,(4,15,14,17),'#f5df9a');r(d,(11,17,13,21),'#e6bb69')
        r(d,(9,18,9,23),shade);r(d,(3,22,4,23),white);r(d,(14,22,15,23),white)
    else:
        r(d,(4,4,14,14),skin);r(d,(13,7,14,12),skinshade)
        r(d,(3,2,15,5),hat);r(d,(3,4,5,9),hat);r(d,(13,4,15,8),hat)
        r(d,(6,8,6,9),dark);r(d,(11,8,11,9),dark);r(d,(8,12,10,12),skinshade)
        r(d,(3,15,15,17),white);r(d,(5,17,6,18),white);r(d,(7,18,8,19),white)
        r(d,(4,20,14,22),'#e3bd65');r(d,(5,23,6,24),'#ecb5a0');r(d,(12,23,13,24),'#ecb5a0')
        r(d,(12,3,14,5),'#d64d47');r(d,(13,4,13,4),'#f7d494')
    return im
def sparkle(d,x,y,c,wide=False):
    r(d,(x,y-2,x,y+2),c);r(d,(x-2,y,x+2,y),c)
    if wide:r(d,(x-1,y-1,x+1,y+1),c)
def ground(d,p):
    # Stepped snowbank and a few snow dots, no enclosing landscape.
    r(d,(5,52,74,59),p['ground']);r(d,(10,50,69,61),p['ground'])
    r(d,(15,62,64,63),p['ground']);r(d,(2,55,78,56),p['ground'])
    r(d,(10,59,69,59),p['shade'])
    for x,y in [(13,55),(37,62),(65,54),(26,58)]:r(d,(x,y,x+2,y),p['light'])
def scene(mode,k):
    p=PALETTES[mode];im=Image.new('RGBA',(W,H));d=ImageDraw.Draw(im)
    ground(d,p)
    if k==11:
        # CMCA's three participants celebrate together under a pixel-letter banner.
        r(d,(24,5,55,17),p['dark']);r(d,(25,6,54,16),p['coat2'])
        letters={'C':['111','100','100','100','111'],
                 'M':['101','111','111','101','101'],
                 'A':['010','101','111','101','101']}
        for i,letter in enumerate('CMCA'):
            for y,row in enumerate(letters[letter]):
                for x,pixel in enumerate(row):
                    if pixel=='1':r(d,(28+i*6+x,9+y,28+i*6+x,9+y),p['trim'])
        for x in (12,68):sparkle(d,x,15,p['star'],True)
        for i,x in enumerate((8,31,54)):
            person=character(mode,i==1)
            if i==2:person=person.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            paste(im,person,x,54)
        for name,x in zip(('gift','green_gift') if mode==0 else ('snowball','mug') if mode==1 else ('pochi','mochi'),(24,57)):
            paste(im,sprite(name,1),x,62,'bc')
        return im
    for x,y in [(8,9),(68,9),(17,20),(59,16),(73,27)]:
        sparkle(d,x,y,p['star'])
    for x,y in [(28,8),(12,33),(46,9),(65,37),(5,24),(75,16)]:
        r(d,(x,y,x+1,y+1),p['light'])
    # A tiny back-layer motif gives the compositions depth while keeping UI white space.
    if mode==0:
        paste(im,sprite('tree',2),8,45,'bc')
        paste(im,sprite('snowman' if k!=2 else 'tree',1),70,47,'bc')
    elif mode==1:
        paste(im,sprite('flake',2),12,31,'bc')
        paste(im,sprite('lantern' if k!=5 else 'flake',1),69,43,'bc')
    else:
        paste(im,sprite('plum',2),12,34,'bc')
        paste(im,sprite('fan' if k!=5 else 'plum',1),69,43,'bc')
    center=SETS[mode][k]
    central=sprite(center,3)
    # Centerpiece and two working characters; fixed foreground silhouettes.
    paste(im,central,40,48,'bc')
    a=character(mode);b=character(mode,True).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    paste(im,a,5,57);paste(im,b,56,57)
    if mode==0:
        paste(im,sprite('gift',1 if center=='gift' else 2),30,61,'bc')
        paste(im,sprite('green_gift',1),47,61,'bc')
    elif mode==1:
        paste(im,sprite('snowball',1),29,61,'bc')
        paste(im,sprite('mug' if center!='mug' else 'mitten',1),49,60,'bc')
    else:
        paste(im,sprite('pochi',1),29,60,'bc')
        paste(im,sprite('mochi' if center!='mochi' else 'kadomatsu',1),48,61,'bc')
    return im
for mode in range(3):
    for k in range(len(SETS[mode])+1):
        scene(mode,k).save(OUT/f'{mode}-{k}.png',optimize=True)
