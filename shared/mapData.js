// Tactical Military Compound: "OUTPOST ECHO"
// Coordinates: X in [-40, 40], Z in [-40, 40], Ground at Y = 0
// Boxes use { id, minX, maxX, minY, maxY, minZ, maxZ, material }
// Ramps use { id, minX, maxX, minZ, maxZ, y0, y1, axis: 'z'|'x', dir: 1|-1, material }
//   axis='z', dir=1 means height rises from y0 at minZ to y1 at maxZ
//   axis='z', dir=-1 means height rises from y0 at maxZ to y1 at minZ

function box(id, cx, cy, cz, sx, sy, sz, material = 'concrete') {
  return {
    id,
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minY: cy - sy / 2,
    maxY: cy + sy / 2,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
    material,
  };
}

export const MAP_DATA = {
  name: 'OUTPOST ECHO',
  halfSize: 40,

  boxes: [
    // --- OUTER PERIMETER WALLS ---
    box('wall_n', 0, 3.5, -40.75, 83, 7, 1.5, 'concrete_wall'),
    box('wall_s', 0, 3.5, 40.75, 83, 7, 1.5, 'concrete_wall'),
    box('wall_w', -40.75, 3.5, 0, 1.5, 7, 83, 'concrete_wall'),
    box('wall_e', 40.75, 3.5, 0, 1.5, 7, 83, 'concrete_wall'),

    // --- CENTRAL COMMAND BUNKER (x: -9..9, z: -9..9) ---
    // 4 Corner walls leaving 6m-wide open gates on N/S/E/W
    box('bunk_nw_w', -9, 2.1, -6, 0.9, 4.2, 6, 'bunker'),
    box('bunk_sw_w', -9, 2.1, 6, 0.9, 4.2, 6, 'bunker'),
    box('bunk_ne_e', 9, 2.1, -6, 0.9, 4.2, 6, 'bunker'),
    box('bunk_se_e', 9, 2.1, 6, 0.9, 4.2, 6, 'bunker'),
    box('bunk_nw_n', -6, 2.1, -9, 6, 4.2, 0.9, 'bunker'),
    box('bunk_ne_n', 6, 2.1, -9, 6, 4.2, 0.9, 'bunker'),
    box('bunk_sw_s', -6, 2.1, 9, 6, 4.2, 0.9, 'bunker'),
    box('bunk_se_s', 6, 2.1, 9, 6, 4.2, 0.9, 'bunker'),

    // Bunker Roof Slab (walkable at Y = 4.4)
    box('bunk_roof', 0, 4.2, 0, 19.2, 0.4, 19.2, 'concrete_floor'),

    // Roof Parapet Cover Walls (height 1.15m above roof -> Y: 4.4..5.55)
    box('roof_parapet_w1', -9.2, 4.98, -5.8, 0.6, 1.15, 6.2, 'hazard'),
    box('roof_parapet_w2', -9.2, 4.98, 5.8, 0.6, 1.15, 6.2, 'hazard'),
    box('roof_parapet_e1', 9.2, 4.98, -5.8, 0.6, 1.15, 6.2, 'hazard'),
    box('roof_parapet_e2', 9.2, 4.98, 5.8, 0.6, 1.15, 6.2, 'hazard'),
    box('roof_parapet_n1', -6.0, 4.98, -9.2, 6.6, 1.15, 0.6, 'concrete'),
    box('roof_parapet_n2', 6.0, 4.98, -9.2, 6.6, 1.15, 0.6, 'concrete'),
    box('roof_parapet_s1', -6.0, 4.98, 9.2, 6.6, 1.15, 0.6, 'concrete'),
    box('roof_parapet_s2', 6.0, 4.98, 9.2, 6.6, 1.15, 0.6, 'concrete'),
    // Center Roof Cover Crate
    box('roof_crate_c', 0, 5.15, 0, 2.4, 1.5, 2.4, 'crate'),

    // Bunker Ground-Floor Center Ammo Crate Stack
    box('bunk_center_crate', 0, 0.85, 0, 3.0, 1.7, 3.0, 'crate'),

    // --- WEST SECTOR (ALPHA BASE & MID-WEST) ---
    // Spawn protection concrete wall
    box('alpha_spawn_wall', -29, 1.6, 0, 1.0, 3.2, 9.0, 'concrete'),
    box('alpha_sandbag_n', -25, 0.65, -7.5, 4.5, 1.3, 1.0, 'sandbag'),
    box('alpha_sandbag_s', -25, 0.65, 7.5, 4.5, 1.3, 1.0, 'sandbag'),

    // West Containers
    box('cont_w_n', -20, 1.6, -15, 6.5, 3.2, 2.8, 'container_olive'),
    box('cont_w_s', -20, 1.6, 15, 6.5, 3.2, 2.8, 'container_tan'),

    // Mid-West Tactical Crouch Barriers
    box('barrier_w_mid1', -14.5, 0.65, -3.5, 1.0, 1.3, 4.2, 'hazard'),
    box('barrier_w_mid2', -14.5, 0.65, 3.5, 1.0, 1.3, 4.2, 'hazard'),

    // North-West Watch Platform (walkable at Y = 3.0)
    box('plat_nw', -33.5, 1.5, -33.5, 9.0, 3.0, 9.0, 'bunker'),
    box('plat_nw_cover_e', -29.3, 3.55, -33.5, 0.6, 1.1, 7.0, 'sandbag'),
    box('plat_nw_cover_s', -35.0, 3.55, -29.3, 4.5, 1.1, 0.6, 'sandbag'),

    // South-West Supply Yard
    box('crate_sw_1', -31, 1.0, 27, 3.0, 2.0, 3.0, 'crate'),
    box('crate_sw_2', -28, 0.65, 29.5, 2.4, 1.3, 2.4, 'crate'),
    box('wall_sw_l', -24, 1.5, 26, 0.9, 3.0, 7.0, 'concrete'),

    // --- EAST SECTOR (BRAVO BASE & MID-EAST) ---
    // Spawn protection concrete wall
    box('bravo_spawn_wall', 29, 1.6, 0, 1.0, 3.2, 9.0, 'concrete'),
    box('bravo_sandbag_n', 25, 0.65, -7.5, 4.5, 1.3, 1.0, 'sandbag'),
    box('bravo_sandbag_s', 25, 0.65, 7.5, 4.5, 1.3, 1.0, 'sandbag'),

    // East Containers
    box('cont_e_n', 20, 1.6, -15, 6.5, 3.2, 2.8, 'container_tan'),
    box('cont_e_s', 20, 1.6, 15, 6.5, 3.2, 2.8, 'container_blue'),

    // Mid-East Tactical Crouch Barriers
    box('barrier_e_mid1', 14.5, 0.65, -3.5, 1.0, 1.3, 4.2, 'hazard'),
    box('barrier_e_mid2', 14.5, 0.65, 3.5, 1.0, 1.3, 4.2, 'hazard'),

    // South-East Watch Platform (walkable at Y = 3.0)
    box('plat_se', 33.5, 1.5, 33.5, 9.0, 3.0, 9.0, 'bunker'),
    box('plat_se_cover_w', 29.3, 3.55, 33.5, 0.6, 1.1, 7.0, 'sandbag'),
    box('plat_se_cover_n', 35.0, 3.55, 29.3, 4.5, 1.1, 0.6, 'sandbag'),

    // North-East Supply Yard
    box('crate_ne_1', 31, 1.0, -27, 3.0, 2.0, 3.0, 'crate'),
    box('crate_ne_2', 28, 0.65, -29.5, 2.4, 1.3, 2.4, 'crate'),
    box('wall_ne_l', 24, 1.5, -26, 0.9, 3.0, 7.0, 'concrete'),

    // --- NORTH FLANKING LANE (z: -34..-22) ---
    box('cont_n_mid', -8, 1.6, -28, 6.5, 3.2, 2.8, 'container_blue'),
    box('cont_n_mid2', 8, 1.6, -28, 6.5, 3.2, 2.8, 'container_olive'),
    box('sandbag_n_center', 0, 0.65, -32, 5.5, 1.3, 1.1, 'sandbag'),
    box('crate_n_1', -15, 0.9, -25, 2.2, 1.8, 2.2, 'crate'),
    box('crate_n_2', 15, 0.9, -25, 2.2, 1.8, 2.2, 'crate'),

    // --- SOUTH FLANKING LANE (z: 22..34) ---
    box('cont_s_mid', -8, 1.6, 28, 6.5, 3.2, 2.8, 'container_olive'),
    box('cont_s_mid2', 8, 1.6, 28, 6.5, 3.2, 2.8, 'container_tan'),
    box('sandbag_s_center', 0, 0.65, 32, 5.5, 1.3, 1.1, 'sandbag'),
    box('crate_s_1', -15, 0.9, 25, 2.2, 1.8, 2.2, 'crate'),
    box('crate_s_2', 15, 0.9, 25, 2.2, 1.8, 2.2, 'crate'),
  ],

  ramps: [
    // North ramp up to Central Bunker Roof (rises from z = -20.0 y=0 to z = -9.6 y=4.4)
    {
      id: 'ramp_bunker_n',
      minX: -2.3,
      maxX: 2.3,
      minZ: -20.0,
      maxZ: -9.6,
      y0: 0,
      y1: 4.4,
      axis: 'z',
      dir: 1,
      material: 'concrete_floor',
    },
    // South ramp up to Central Bunker Roof (rises from z = 20.0 y=0 to z = 9.6 y=4.4)
    {
      id: 'ramp_bunker_s',
      minX: -2.3,
      maxX: 2.3,
      minZ: 9.6,
      maxZ: 20.0,
      y0: 0,
      y1: 4.4,
      axis: 'z',
      dir: -1,
      material: 'concrete_floor',
    },
    // NW Watch Platform ramp (rises from z = -21.5 y=0 to z = -29.0 y=3.0)
    {
      id: 'ramp_plat_nw',
      minX: -32.4,
      maxX: -29.4,
      minZ: -29.0,
      maxZ: -21.5,
      y0: 0,
      y1: 3.0,
      axis: 'z',
      dir: -1,
      material: 'concrete_floor',
    },
    // SE Watch Platform ramp (rises from z = 21.5 y=0 to z = 29.0 y=3.0)
    {
      id: 'ramp_plat_se',
      minX: 29.4,
      maxX: 32.4,
      minZ: 21.5,
      maxZ: 29.0,
      y0: 0,
      y1: 3.0,
      axis: 'z',
      dir: 1,
      material: 'concrete_floor',
    },
  ],

  spawns: {
    alpha: [
      { x: -35, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: -35, y: 0, z: -7, yaw: -Math.PI / 2 },
      { x: -35, y: 0, z: 7, yaw: -Math.PI / 2 },
      { x: -33, y: 0, z: -15, yaw: -Math.PI / 2 },
      { x: -33, y: 0, z: 15, yaw: -Math.PI / 2 },
      { x: -35, y: 0, z: 22, yaw: -Math.PI / 2 },
    ],
    bravo: [
      { x: 35, y: 0, z: 0, yaw: Math.PI / 2 },
      { x: 35, y: 0, z: -7, yaw: Math.PI / 2 },
      { x: 35, y: 0, z: 7, yaw: Math.PI / 2 },
      { x: 33, y: 0, z: -15, yaw: Math.PI / 2 },
      { x: 33, y: 0, z: 15, yaw: Math.PI / 2 },
      { x: 35, y: 0, z: -22, yaw: Math.PI / 2 },
    ],
    ffa: [
      { x: -35, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: 35, y: 0, z: 0, yaw: Math.PI / 2 },
      { x: 0, y: 0, z: -36, yaw: Math.PI },
      { x: 0, y: 0, z: 36, yaw: 0 },
      { x: -35, y: 0, z: 20, yaw: -Math.PI / 2 },
      { x: 35, y: 0, z: -20, yaw: Math.PI / 2 },
      { x: -20, y: 0, z: -35, yaw: Math.PI },
      { x: 20, y: 0, z: 35, yaw: 0 },
      { x: -20, y: 0, z: 35, yaw: 0 },
      { x: 20, y: 0, z: -35, yaw: Math.PI },
      { x: -34, y: 0, z: -16, yaw: -Math.PI / 2 },
      { x: 34, y: 0, z: 16, yaw: Math.PI / 2 },
    ],
  },

  // Navigation waypoints for Tactical AI Bots (all verified obstacle-free!)
  waypoints: [
    { x: -33, y: 0, z: 0 },      // 0: Alpha base center
    { x: -25, y: 0, z: -11 },    // 1: Alpha NW lane
    { x: -25, y: 0, z: 11 },     // 2: Alpha SW lane
    { x: -16, y: 0, z: -8 },     // 3: Mid-west north
    { x: -16, y: 0, z: 8 },      // 4: Mid-west south
    { x: -12, y: 0, z: 0 },      // 5: Bunker West entrance
    { x: 0, y: 0, z: -5.5 },     // 6: Bunker inside North
    { x: 0, y: 0, z: 5.5 },      // 7: Bunker inside South
    { x: -5.5, y: 0, z: 0 },     // 8: Bunker inside West
    { x: 5.5, y: 0, z: 0 },      // 9: Bunker inside East
    { x: 12, y: 0, z: 0 },       // 10: Bunker East entrance
    { x: 16, y: 0, z: -8 },      // 11: Mid-east north
    { x: 16, y: 0, z: 8 },       // 12: Mid-east south
    { x: 25, y: 0, z: -11 },     // 13: Bravo NE lane
    { x: 25, y: 0, z: 11 },      // 14: Bravo SE lane
    { x: 33, y: 0, z: 0 },       // 15: Bravo base center
    { x: -15, y: 0, z: -21 },    // 16: North lane west
    { x: 0, y: 0, z: -22 },      // 17: North ramp foot
    { x: 15, y: 0, z: -21 },     // 18: North lane east
    { x: -15, y: 0, z: 21 },     // 19: South lane west
    { x: 0, y: 0, z: 22 },       // 20: South ramp foot
    { x: 15, y: 0, z: 21 },      // 21: South lane east
    { x: 0, y: 4.4, z: -6 },     // 22: Bunker roof north
    { x: 0, y: 4.4, z: 6 },      // 23: Bunker roof south
    { x: -20, y: 0, z: -34 },    // 24: Far NW flank
    { x: 20, y: 0, z: 34 },      // 25: Far SE flank
    { x: 20, y: 0, z: -34 },     // 26: Far NE flank
    { x: -20, y: 0, z: 34 },     // 27: Far SW flank
  ],
};
