import fs from 'node:fs'
const sizes=[256,160,132,96,168,192,140]
const rec=[
['valen_citadel','Cidadela de Valen',1,50,'Planícies e muralhas','Comece na fonte, siga ao sul até o cemitério e depois cace nas florestas do leste e nos campos do oeste.','Armas de ferro','Brasa de Arven',128,128],
['kharad_dunes','Dunas de Kharad',50,120,'Deserto e oásis','Cruze o oásis e a necrópole. O guardião das dunas protege um veio de joias.','Joias de forja','Sultão da Areia',20,128],
['deep_catacombs','Catacumbas Profundas',120,220,'Criptas e galerias','Cuidado com os arqueiros nas passagens estreitas. Caçadores de elite guardam peças excelentes.','Equipamento excelente','Rei dos Ossos',66,116],
['forgotten_tower','Torre dos Esquecidos',220,300,'Sete andares de névoa','Vença o guardião de cada andar para subir a escada. O último guarda o primeiro par de asas.','Asas de névoa','Vigia Astral',12,12],
['submerged_abyss','Abismo Submerso',300,380,'Recifes e ruínas','Atravesse o recife azul. Os magos das profundezas atacam de longe.','Asas de maré','Aurora Glacial',20,140],
['aether_plain','Planície de Éter',380,450,'Vales de cristal','Cruze as pontes de pedra e enfrente o dragão que guarda o coração de Éter.','Asas de éter','Asa do Abismo',24,158],
['throne_citadel','Cidadela do Trono',1,450,'Treino de cerco solo','Rompa dois trechos da muralha, conquiste o pátio e derrube o regente na sala do trono.','Joias de treino','Regente de Ferro',70,124]
]
const spots=[
 [['slime','Slime',128,158,4,4,6,1,0],['skeleton_warrior','Esqueleto',128,185,5,6,7,9,1],['spider','Aranha',128,223,5,6,7,15,0],['goblin','Goblin',182,128,5,6,7,20,1],['dark_bull','Touro sombrio',60,128,6,8,8,25,0],['dark_mage','Mago sombrio',25,128,6,8,9,38,2]],
 [['scarab','Escaravelho',43,118,4,5,6,50,0],['sand_mage','Mago da areia',80,80,5,6,7,73,2],['jackal','Chacal dourado',128,38,6,8,9,96,1]],
 [['sentry','Guarda da cripta',66,92,4,5,7,120,1],['revenant','Arqueiro morto',26,66,5,7,8,150,2],['lich','Lorde esqueleto',98,30,6,8,9,186,1]],
 [['specter','Espectro da torre',48,48,5,6,7,220,2]],
 [['eel','Enguia abissal',42,120,5,5,7,300,0],['siren','Sereia espectral',94,79,5,6,7,324,2],['triton','Tritão ancestral',138,33,6,8,8,352,1]],
 [['griffin','Grifo de cinzas',36,148,5,6,7,380,0],['aether','Sentinela de éter',96,96,5,7,8,401,1],['herald','Arauto do caos',155,38,6,8,10,425,2]],
 [['wall','Muralha',70,94,5,2,10,1,1],['warden','Guarda do pátio',70,62,5,6,8,1,1],['king','Guarda real',70,26,5,6,8,1,2]]
]
const blocks=[
 [[108,108,124,109],[132,108,148,109],[108,147,124,148],[132,147,148,148],[108,109,109,124],[108,132,109,147],[147,109,148,124],[147,132,148,147],[0,77,124,87],[132,77,256,87],[112,113,118,119],[138,113,144,119],[112,137,118,143],[138,137,144,143]],
 [[40,61,63,82],[102,98,112,112],[118,52,127,59]],
 [[0,0,12,132],[120,0,132,132],[12,0,120,12],[12,120,120,132],[12,101,60,105],[72,101,120,105],[12,78,50,82],[81,78,120,82],[38,44,85,56],[12,44,20,56],[12,14,78,33],[92,46,120,50],[40,60,44,71],[78,68,82,78]],
 [[0,20,34,24],[62,20,96,24],[22,32,25,63],[71,32,74,63],[0,72,34,76],[62,72,96,76]],
 [[67,20,75,60],[71,108,109,116],[112,64,139,69]],
 [[55,0,69,130],[55,144,69,192],[124,0,136,48],[124,64,136,192]],
 [[0,90,61,98],[79,90,140,98],[0,40,61,44],[79,40,140,44],[37,7,42,40],[98,7,103,40],[37,5,103,10]]
]
const portals=[
 [[240,128,1],[128,15,3],[128,49,2],[141,97,6],[128,243,4],[15,160,5]],
 [[12,128,0],[143,22,2]],[[66,111,0],[107,17,3]],[[12,6,0],[86,85,4]],[[14,140,0],[152,20,5]],[[14,158,0],[172,23,6]],[[70,131,0]]
]
const npcs=[['blacksmith','Ferreiro','shop_gear',128,112],['vault','Baú','storage',128,142],['mage_merchant','Pergaminhos','shop_magic',114,128],['alchemist','Poções','shop_potion',142,128],['stable','Estábulo','mount',135,142],['artisan','Forja','enhance',135,112],['duel','Arena de treino','duel',128,69]]
const maps=rec.map(([map_id,name,min,max,biome,intro,loot,boss,x,y],i)=>({
 map_id,name,min,max,biome,intro,loot,boss,size:{width:sizes[i],height:sizes[i]},spawn:{x,y},
 safe_zone:i===0?{x1:108,y1:108,x2:148,y2:148}:null,
 npcs:i?[]:npcs.map(([id,name,type,x,y])=>({id,name,type,x,y})),
 portals:portals[i].map(([x,y,j])=>({from:{x,y,radius:3},to_map:rec[j][0],to_pos:{x:rec[j].at(-2),y:rec[j].at(-1)},min_level:rec[j][2]})),
 spots:spots[i].map(([monster_id,name,x,y,radius,count,respawn_sec,level,type])=>({monster_id,name,x,y,radius,count,respawn_sec,level,type,elite:count>=8})),
 collision:blocks[i],floors:i===3?7:1
}))
fs.mkdirSync('public/maps',{recursive:true})
for(const m of maps)fs.writeFileSync('public/maps/'+m.map_id+'.json',JSON.stringify(m,null,2)+'\n')
fs.writeFileSync('public/maps.mjs','// Generated from maps-build.mjs\nexport const maps='+JSON.stringify(maps)+'\n')

