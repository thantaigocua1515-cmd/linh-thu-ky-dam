import json
V = 'low top-down'
B = 'ancient Chinese xianxia style, '
def o(name, desc, w=192, h=192): return {'name': 'env_' + name, 'kind': 'object', 'description': desc, 'image_size': {'width': w, 'height': h}, 'view': V, 'detail': 'high detail'}
J = [
 o('house_a', B + 'village house, white plaster walls, red lacquered wooden pillars, curved dark teal tiled roof with upturned eaves, paper windows, stone base'),
 o('house_b', B + 'two-storey wooden house, dark brown timber walls, orange clay tiled curved roof, hanging red lanterns, wooden balcony'),
 o('house_c', B + 'small thatched cottage with bamboo walls, straw roof, firewood stack and clay pots beside the door'),
 o('inn', B + 'large inn with wide double-eave grey tiled roof, red pillars, signboard, red lanterns and wooden porch'),
 o('pagoda', B + 'three-tiered pagoda temple, red walls, golden roof ornaments, jade green tiles, stone stairs'),
 o('forge', B + 'blacksmith forge, open stone furnace with glowing coals, anvil, weapon rack, tiled roof on wooden posts'),
 o('tower', B + 'wooden watchtower on stone base, small curved roof on top, red flag', 128, 256),
 o('shrine', B + 'small stone shrine with incense burner, offering table, tiny curved roof and hanging talismans', 128, 128),
 o('stall', B + 'market stall with striped cloth awning, baskets of fruit and herbs, wooden counter', 160, 160),
 o('well', B + 'stone water well with wooden pulley frame and small tiled roof, bucket', 128, 128),
 o('barn', B + 'beast sanctuary barn, large wooden stable with curved roof, hay bales, feeding trough, fence', 192, 192),
 o('incubator', B + 'spirit egg incubator hut, round jade pavilion with glowing crystal brazier in the middle', 160, 160),
 o('arena_gate', B + 'grand arena entrance gate, red stone archway with golden dragon carvings and banners', 192, 192),
 o('dungeon_gate', B + 'ancient mossy stone portal gate in bamboo forest, glowing green rune circle inside the arch', 192, 192),
 o('bridge', B + 'arched red wooden bridge with carved railings', 192, 128),
 o('bamboo_2', 'dense cluster of tall green bamboo stalks with leaves, pixel art game tree', 128, 192),
 o('pine', 'old twisted chinese pine tree with layered dark green needle clouds, pixel art game tree', 160, 192),
 o('sakura', 'cherry blossom tree with pink flowers and falling petals, pixel art game tree', 160, 192),
 o('willow', 'weeping willow tree with long hanging green branches, pixel art game tree', 160, 192),
 o('maple_2', 'red maple tree with bright autumn leaves, pixel art game tree', 160, 192),
 o('swamp_2', 'dead gnarled swamp tree with hanging moss and purple glowing fungi, pixel art', 160, 192),
 o('mushroom_2', 'cluster of giant glowing purple and teal mushrooms, pixel art', 128, 128),
 o('volcano_2', 'charred black dead tree with glowing ember cracks, volcanic, pixel art', 128, 192),
 o('bush_2', 'round flowering bush with small white and yellow flowers, pixel art', 96, 96),
 o('reeds', 'clump of swamp reeds and cattails with lily pads, pixel art', 96, 96),
 o('rock_moss', 'large mossy boulder with small ferns, pixel art', 128, 96),
 o('rock_lava', 'jagged black volcanic rock with glowing lava veins, pixel art', 128, 96),
 o('crystal', 'cluster of glowing purple spirit crystals growing from rock, pixel art', 96, 128),
 o('lantern', B + 'stone lantern pillar with warm glowing light inside', 64, 128),
 o('statue', B + 'stone guardian lion statue on pedestal', 96, 128),
]
N = [('blacksmith', 'muscular blacksmith with leather apron and hammer'), ('guard', 'city guard in red lacquered armour holding a spear'),
     ('villager', 'young village woman in simple blue hanfu carrying a basket'), ('child', 'small child in red outfit with two hair buns'),
     ('monk', 'old bald monk in saffron robe holding prayer beads'), ('fisher', 'fisherman with straw conical hat and fishing rod'),
     ('farmer', 'farmer in straw hat carrying a hoe'), ('innkeeper', 'plump innkeeper in brown robes with a towel on shoulder')]
for n, d in N: J.append(o('npc_' + n, 'single xianxia ' + d + ', full body standing facing the viewer, pixel art character', 96, 96))
json.dump(J, open('envjobs.json', 'w'), indent=1); print(len(J))
