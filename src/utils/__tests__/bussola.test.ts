import { describe, expect, it } from 'vitest';
import {
  direzioneDaEvento,
  geografica,
  gradiDelSettore,
  inclinazione,
  mediaCircolare,
  normalizza,
  settore
} from '../bussola';

describe('la bussola del telefono', () => {
  it('iPhone: webkitCompassHeading; Android: 360 − alpha solo se assoluto', () => {
    expect(direzioneDaEvento({ webkitCompassHeading: 212 })).toBe(212);
    expect(direzioneDaEvento({ webkitCompassHeading: 370 })).toBe(10);
    expect(direzioneDaEvento({ alpha: 90, absolute: true })).toBe(270);
    expect(direzioneDaEvento({ alpha: 0, absolute: true })).toBe(0);
    expect(direzioneDaEvento({ alpha: 90, absolute: false })).toBeNull();
    expect(direzioneDaEvento({})).toBeNull();
    expect(direzioneDaEvento({ webkitCompassHeading: Number.NaN })).toBeNull();
  });

  it('media sul cerchio: 359° e 1° fanno 0°, non 180°; la dispersione', () => {
    const m = mediaCircolare([359, 1, 0])!;
    expect(Math.min(m.media, 360 - m.media)).toBeLessThan(0.01);
    expect(m.dispersione).toBeLessThan(2);
    expect(mediaCircolare([200, 210, 220])!.media).toBeCloseTo(210, 5);
    expect(mediaCircolare([0, 90, 180, 270, 10, 100])!.dispersione).toBeGreaterThan(40);
    expect(mediaCircolare([])).toBeNull();
    expect(mediaCircolare([0, 180])).toBeNull();
  });

  it('settori: centrati sulle direzioni, al confine si arrotonda', () => {
    expect(settore(0)).toBe('N');
    expect(settore(22)).toBe('N');
    expect(settore(23)).toBe('NE');
    expect(settore(212)).toBe('SW');
    expect(settore(270)).toBe('W');
    expect(settore(338)).toBe('N');
    expect(settore(-90)).toBe('W');
    expect(gradiDelSettore('SW')).toBe(225);
    expect(gradiDelSettore('H')).toBeNull();
  });

  it('declinazione: dal nord magnetico al geografico; inclinazione', () => {
    expect(geografica(358)).toBe(2);
    expect(geografica(100, 0)).toBe(100);
    expect(normalizza(-10)).toBe(350);
    expect(inclinazione({ beta: 10, gamma: -40 })).toBe(40);
    expect(inclinazione({ beta: null, gamma: 3 })).toBeNull();
  });
});
