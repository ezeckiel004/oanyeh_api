import { ValidationDomainError } from '../../../../shared/domain/domain-error';

export interface GeoLocationInput {
  latitude: number | null;
  longitude: number | null;
  searchRadiusKm: number | null;
}

export class GeoLocation {
  static readonly MIN_RADIUS_KM = 5;
  static readonly MAX_RADIUS_KM = 500;

  private constructor(
    readonly latitude: number | null,
    readonly longitude: number | null,
    readonly searchRadiusKm: number | null,
  ) {}

  static create(input: GeoLocationInput): GeoLocation {
    const { latitude, longitude, searchRadiusKm } = input;

    if ((latitude === null) !== (longitude === null)) {
      throw new ValidationDomainError(
        'La latitude et la longitude doivent être renseignées ensemble.',
      );
    }

    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      throw new ValidationDomainError('La latitude doit être comprise entre -90 et 90.');
    }

    if (
      longitude !== null &&
      (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)
    ) {
      throw new ValidationDomainError('La longitude doit être comprise entre -180 et 180.');
    }

    if (searchRadiusKm !== null) {
      if (
        !Number.isInteger(searchRadiusKm) ||
        searchRadiusKm < GeoLocation.MIN_RADIUS_KM ||
        searchRadiusKm > GeoLocation.MAX_RADIUS_KM
      ) {
        throw new ValidationDomainError(
          `Le rayon de recherche doit être compris entre ${GeoLocation.MIN_RADIUS_KM} et ${GeoLocation.MAX_RADIUS_KM} km.`,
        );
      }
    }

    return new GeoLocation(latitude, longitude, searchRadiusKm);
  }
}
