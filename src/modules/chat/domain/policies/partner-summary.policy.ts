import { CoordinatesSnapshot } from '../entities/chat-types';

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export class PartnerSummaryPolicy {
  static calculateAgeInYearsUtc(birthDate: Date, nowUtc: Date): number {
    let age = nowUtc.getUTCFullYear() - birthDate.getUTCFullYear();
    const monthDiff = nowUtc.getUTCMonth() - birthDate.getUTCMonth();
    const dayDiff = nowUtc.getUTCDate() - birthDate.getUTCDate();

    if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
      age -= 1;
    }

    return age;
  }

  static computeRoundedDistanceKm(
    from: CoordinatesSnapshot | null,
    to: CoordinatesSnapshot | null,
  ): number | null {
    if (
      !from ||
      !to ||
      from.latitude === null ||
      from.longitude === null ||
      to.latitude === null ||
      to.longitude === null
    ) {
      return null;
    }

    const dLat = toRadians(to.latitude - from.latitude);
    const dLng = toRadians(to.longitude - from.longitude);
    const lat1 = toRadians(from.latitude);
    const lat2 = toRadians(to.latitude);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(EARTH_RADIUS_KM * c);
  }
}
