/** What each part of the 3D car does, in general terms: nothing here is about one team's car. */
export const CAR_PARTS = {
  front_wing: ['Front wing', 'The first part to meet the air. It presses the front tyres onto the track and steers the air around the rest of the car. Since 2026 its flaps move too, to cut drag on straights.'],
  nose: ['Nose', 'Holds the front wing, and is built to crumple and soak up the energy of a frontal crash.'],
  suspension: ['Suspension', 'The arms that join the wheels to the car. They keep the tyres flat on the road over bumps and kerbs, and through corners.'],
  wheels: ['Wheels and tyres', 'The only parts that touch the track. The brakes sit inside the wheels. The rears are wider because they put the power down. The coloured band shows the tyre: red is soft, yellow is medium and white is hard.'],
  monocoque: ['Survival cell', 'The very strong carbon fibre shell the driver sits in. The nose bolts to its front and the engine to its back.'],
  halo: ['Halo', 'The titanium bar around the cockpit. It protects the driver’s head from large objects and from other cars.'],
  driver: ['Driver', 'The helmet is tough, fire resistant and light, with a radio inside. Drivers also wear a neck support called HANS that is tethered to it.'],
  sidepods: ['Sidepods', 'The openings feed air to the radiators that cool the engine and battery. Their shape guides air to the back of the car.'],
  floor: ['Floor', 'Air speeding up under the car lowers the pressure there and sucks the car onto the track. The rising part at the back is the diffuser.'],
  battery: ['Battery', 'Stores energy saved under braking and gives it back as extra power. It sits low down inside the survival cell, behind the driver.'],
  power_unit: ['Power unit', 'A 1.6 litre turbocharged V6 petrol engine working together with an electric motor. The exhaust runs out at the back.'],
  engine_cover: ['Engine cover', 'The body over the engine. The opening above the driver’s head feeds air to the engine, and the fin steadies the car.'],
  rear_wing: ['Rear wing', 'Presses the rear tyres down for grip in corners. Its flap can open on straights to cut drag and gain speed. The red light below it helps drivers behind see the car in the rain.'],
} as const;

export type CarPart = keyof typeof CAR_PARTS;

/** What the air does at each part. The parts inside the car have none. */
export const CAR_AIR: Partial<Record<CarPart, string>> = {
  front_wing: 'The air meets this first. It speeds up under the wing, where the pressure drops, and that pulls the front of the car down.',
  nose: 'It splits the air: some goes over the car and some goes under it.',
  suspension: 'The arms are flat and smooth, so the air slips past them on its way to the sidepods and the floor.',
  wheels: 'Open wheels leave a wide trail of messy air behind them, the yellow lines, and that slows the car down.',
  halo: 'The air has to go around the bar, and leaves it a little messier than it came.',
  driver: 'The helmet sits in the air stream, so it is shaped to let the air pass smoothly to the engine cover.',
  sidepods: 'Some air goes in to cool the car. The rest follows the outside, down and in towards the back.',
  floor: 'The gap to the road is small, so the air speeds up and its pressure drops. That sucks the car down. At the back it spreads out again through the diffuser.',
  engine_cover: 'It guides the air smoothly to the rear wing. The opening at the top takes some in for the engine.',
  rear_wing: 'It throws the air up, and that pushes the car down. With the flap open it throws up less: less grip, but less drag and a smaller trail.',
};

/** What a car close behind another one gains on a straight and loses in a corner. */
export const CAR_BEHIND = {
  tow: ['Slipstream', 'On a straight, the car in front pushes the air aside, so the grey car behind has less of it to push through. Its red arrow is shorter: less drag, so it goes faster and can pull out to pass.'],
  corner: ['Dirty air', 'In a corner, the messy air spoils the grey car’s wings and floor. Its white arrows are shorter: less grip, so it has to slow down more. It also slides, which wears its tyres and makes them hot.'],
} as const;

/** Model objects that belong to a part with another name: the wheels are one part, and flaps and numbers go with what they sit on. */
const BELONGS: Record<string, CarPart> = { front_flap_l: 'front_wing', front_flap_r: 'front_wing', rear_flap: 'rear_wing', number_panel: 'nose', number_side: 'engine_cover' };
export const partOf = (object: string) => BELONGS[object] ?? ((object.startsWith('wheel') ? 'wheels' : object) as CarPart);
