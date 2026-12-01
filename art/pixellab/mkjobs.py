import json
C = {  # id: (subject, locomotion, attack)
 'linhho': ('a turquoise three-tailed spirit fox with a crystal horn','walk','lunging forward and biting, tails flaring'),
 'truchung': ('a panda warrior wearing green jade armour','walk','rearing up and slamming both paws down'),
 'loiung': ('a purple thunder eagle with lightning feathers','fly','beating its wings hard and diving forward with talons out'),
 'thanhloc': ('a jade deer with glowing cherry-blossom antlers','walk','lowering its head and thrusting its glowing antlers forward'),
 'phongthu': ('a tiny flying squirrel riding the wind','fly','spinning forward in a quick whirlwind dash'),
 'docthiem': ('a poison toad holding a gold coin in its mouth','hop','puffing up its throat and spitting poison forward'),
 'thuymang': ('a blue-scaled water serpent with fins of flowing water','slither','rearing back and striking forward with open jaws'),
 'linhdang': ('a paper lantern spirit with a blue ghost flame','float','flaring its ghost flame brightly and pulsing forward'),
 'docdiep': ('a giant poison moth with glittering wings','fly','flapping its wings strongly to scatter glowing dust forward'),
 'ngacthu': ('a mossy stone-armoured crocodile with a lotus on its back','walk','snapping its jaws forward and swinging its head'),
 'hoakylan': ('a red-scaled fire qilin with a golden flame mane','walk','rearing up on hind legs and stomping down with fiery hooves'),
 'nhamquy': ('a volcanic rock tortoise with a smoking crater on its shell','walk','stomping the ground hard with its front legs'),
 'viemlang': ('a black fire wolf with a burning mane','walk','pouncing forward and slashing with its claws'),
 'hoatuoc': ('a round baby phoenix made of fire feathers','fly','flapping its wings and shooting forward a burst of flame'),
 'tinhthach': ('a pangolin with purple quartz crystal scales','walk','curling into a ball and rolling forward then uncurling'),
 'boss_truc': ('a huge jade bamboo dragon king','float','rearing its head back and roaring forward'),
 'boss_dam': ('a giant three-headed poison serpent','slither','all three heads striking forward in turn'),
 'boss_lua': ('a huge lava phoenix empress','fly','spreading its wings wide and beating them down with a burst of fire'),
}
LOCO = {'walk': 'walking forward, legs stepping in a natural gait', 'fly': 'flying in place, wings flapping in a smooth loop',
        'hop': 'hopping forward in small bouncy hops', 'slither': 'slithering forward, body undulating in waves',
        'float': 'floating and bobbing gently in the air'}
IDLE = {'walk': 'idle breathing, chest rising and falling, small head and tail movement', 'fly': 'hovering in place with slow wing beats',
        'hop': 'idle breathing, throat pulsing', 'slither': 'idle, body swaying slowly and tongue flicking', 'float': 'idle, bobbing slowly with flame flickering'}
jobs = []
for sp, (subj, loco, atk) in C.items():
    base = {'kind': 'anim', 'src': sp + '.png', 'view': 'side', 'subject_description': subj, 'initial_pose': 'standing in side profile'}
    jobs.append({**base, 'name': sp + '_walk', 'description': LOCO[loco], 'frame_count': 8})
    jobs.append({**base, 'name': sp + '_idle', 'description': IDLE[loco], 'frame_count': 4})
    jobs.append({**base, 'name': sp + '_attack', 'description': atk + ', then returning to the start pose', 'frame_count': 8})
H = {'hero_nam': 'a young male xianxia beast tamer in teal robes with a red scarf', 'hero_nu': 'a young female xianxia beast tamer in pink and white robes'}
for hk, subj in H.items():
    for d in ['south', 'south-east', 'east', 'north-east', 'north']:
        base = {'kind': 'anim', 'src': f'{hk}/{d}.png', 'view': 'low top-down', 'direction': d, 'subject_description': subj, 'initial_pose': f'standing upright facing {d}'}
        jobs.append({**base, 'name': f'{hk}_walk_{d}', 'description': 'walking forward, legs stepping and arms swinging naturally', 'frame_count': 8})
        if d in ('south', 'east', 'north'):
            jobs.append({**base, 'name': f'{hk}_idle_{d}', 'description': 'idle breathing, robe and scarf swaying slightly', 'frame_count': 4})
            jobs.append({**base, 'name': f'{hk}_attack_{d}', 'description': 'casting a spell: raising one hand and throwing a glowing paper talisman forward, then returning to the start pose', 'frame_count': 8})
# hero walk first so heroes finish early; creatures interleaved
jobs.sort(key=lambda j: (0 if j['name'].startswith('hero') else 1))
json.dump(jobs, open('jobs.json', 'w'), indent=1)
print(len(jobs))
