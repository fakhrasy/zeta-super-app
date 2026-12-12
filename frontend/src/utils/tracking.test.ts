import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRemainingEta,
  interpolateDriverPosition,
  getOrderTrackingStages,
} from './tracking.ts';
import type { UnifiedOrder } from '../types/index.ts';

test('calculateRemainingEta calculates correct distance and eta', () => {
  // At 50% progress of a 10 km trip
  const res = calculateRemainingEta(10, 50, 30);
  assert.equal(res.distanceRemainingKm, 5.0);
  assert.ok(res.etaMinutes > 0, 'ETA should be greater than 0');

  // At 100% progress
  const finished = calculateRemainingEta(10, 100, 30);
  assert.equal(finished.distanceRemainingKm, 0);
  assert.equal(finished.etaMinutes, 0);

  // At 0% progress
  const start = calculateRemainingEta(5, 0, 30);
  assert.equal(start.distanceRemainingKm, 5.0);
  assert.ok(start.etaMinutes >= 10);
});

test('interpolateDriverPosition smoothly returns coordinates within bounds', () => {
  const pickup = { lat: -6.2, lng: 106.8 };
  const dropoff = { lat: -6.3, lng: 106.9 };

  // At 0% progress, coordinates should match pickup approximately
  const pos0 = interpolateDriverPosition(pickup, dropoff, 0);
  assert.ok(Math.abs(pos0.lat - pickup.lat) < 0.001);
  assert.ok(Math.abs(pos0.lng - pickup.lng) < 0.001);

  // At 50% progress, coordinates should be intermediate
  const pos50 = interpolateDriverPosition(pickup, dropoff, 50);
  assert.ok(pos50.lat < pickup.lat && pos50.lat > dropoff.lat);

  // At 100% progress, coordinates should match dropoff
  const pos100 = interpolateDriverPosition(pickup, dropoff, 100);
  assert.ok(Math.abs(pos100.lat - dropoff.lat) < 0.001);
  assert.ok(Math.abs(pos100.lng - dropoff.lng) < 0.001);
});

test('getOrderTrackingStages maps stages correctly for food and ride orders', () => {
  const foodOrder: UnifiedOrder = {
    id: 'ord-102',
    code: 'FOOD-261016-4412',
    type: 'food',
    title: 'ZetaFood: Dapur Zeta Spesial',
    pickupLocation: 'Dapur Zeta Spesial (Menteng)',
    destinationLocation: 'Kuningan City',
    distanceKm: 3.4,
    fare: 40800,
    status: 'driver_assigned',
    createdAt: '11:05 WIB',
    customerName: 'Fakhri Rasyid',
    customerPhone: '0812-4411-9022',
    driverName: 'Ahmad Fauzi',
  };

  const stages = getOrderTrackingStages(foodOrder);
  assert.equal(stages.length, 5);
  assert.equal(stages[0].isCompleted, true);
  assert.equal(stages[1].isCompleted, true);
  assert.equal(stages[2].isActive, true);
  assert.equal(stages[4].isCompleted, false);
});

test('S3: getOrderTrackingStages never invents stage timestamps', () => {
  // No hardcoded clock times (e.g. 08:00/09:00/10:00 WIB) and no
  // "Estimasi HH:MM" — real times come from order.createdAt / events.
  // Previously a stage stamped 09:00 WIB on an order created 07:33.
  const base: UnifiedOrder = {
    id: 'ord-103',
    code: 'RIDE-261107-0001',
    type: 'ride',
    title: 'ZetaRide',
    pickupLocation: 'Menteng',
    destinationLocation: 'Kuningan',
    distanceKm: 0,
    fare: 15000,
    status: 'pending',
    createdAt: '2026-11-07T07:33:00+07:00',
    customerName: 'Fakhri Rasyid',
    customerPhone: '0812-0000-0000',
  };
  for (const type of ['ride', 'food', 'market', 'send'] as const) {
    const stages = getOrderTrackingStages({ ...base, type });
    assert.equal(stages.length, 5);
    for (const s of stages) {
      assert.equal(s.timestamp, '—', `${type}/${s.id} must not invent a time`);
      assert.ok(!/Estimasi/.test(s.timestamp));
    }
  }
});

test('S3: calculateRemainingEta with no route distance reports zero distance', () => {
  // The old `distanceKm || 3.2` fallback produced "3.2 km remaining"
  // next to "Total rute: 0 km". With distance 0 there is no ETA basis.
  const res = calculateRemainingEta(0, 0, 32);
  assert.equal(res.distanceRemainingKm, 0);
});
