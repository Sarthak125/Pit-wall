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

/** Model objects that belong to a part with another name: the wheels are one part, and flaps and numbers go with what they sit on. */
const BELONGS: Record<string, CarPart> = { front_flap_l: 'front_wing', front_flap_r: 'front_wing', rear_flap: 'rear_wing', number_panel: 'nose', number_side: 'engine_cover' };
export const partOf = (object: string) => BELONGS[object] ?? ((object.startsWith('wheel') ? 'wheels' : object) as CarPart);
