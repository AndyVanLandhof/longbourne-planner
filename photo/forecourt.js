import { cars, createCar } from './cars.js'
import { createPoodle } from './poodle.js'
import { north } from './terrain.js'

// Park on the outer strip of gravel, clear of the drive and garage doors.
// The nose of each model is local -Z. Small differences in parking angle
// and setback keep the row informal.
export const parking = [
  { kind: 'discovery', x: -27.15, z: 23.21, yaw: Math.PI - .025 },
  { kind: 'macan', x: -30.4, z: 23.06, yaw: Math.PI + .019 },
  { kind: 'velar', x: -33.75, z: 23.27, yaw: Math.PI - .012 },
  { kind: 'mini', x: -37.0, z: 22.87, yaw: Math.PI + .048 }
]

// The terrace steps follow the building axes. Face the dog towards map west.
export const terraceSeat = { x: -35.85, z: -14.2, yaw: -Math.atan2(north[1], north[0]) }
const ground = -.15

export function addForecourt(group, contact) {
  for (const { kind, x, z, yaw } of parking) {
    const car = createCar(kind)
    car.position.set(x, ground, z)
    car.rotation.y = yaw
    car.userData.location = 'East car park'
    group.add(car)
    const { width, length, axle, wheelbase, tyre } = cars[kind]
    contact(x, ground, z, width * 1.65, length * 1.4)
    for (const s of [axle, axle + wheelbase]) {
      for (const side of [-1, 1]) {
        const dx = side * (width - tyre) / 2, dz = s - length / 2
        contact(x + dx * Math.cos(yaw) + dz * Math.sin(yaw), ground,
          z - dx * Math.sin(yaw) + dz * Math.cos(yaw), tyre * 2.6, .67)
      }
    }
  }
  const dog = createPoodle()
  dog.position.set(terraceSeat.x, ground, terraceSeat.z)
  dog.rotation.y = terraceSeat.yaw
  dog.userData.location = 'West terrace'
  group.add(dog)
}
