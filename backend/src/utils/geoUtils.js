'use strict';

const EARTH_RADIUS_KM = 6371.0;

function isValidCoordinate(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return false;
  }
  const numLat = parseFloat(lat);
  const numLng = parseFloat(lng);
  if (isNaN(numLat) || isNaN(numLng)) return false;
  return numLat >= -90.0 && numLat <= 90.0 && numLng >= -180.0 && numLng <= 180.0;
}

function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const pLat1 = parseFloat(lat1);
  const pLon1 = parseFloat(lon1);
  const pLat2 = parseFloat(lat2);
  const pLon2 = parseFloat(lon2);

  if (isNaN(pLat1) || isNaN(pLon1) || isNaN(pLat2) || isNaN(pLon2)) {
    return null;
  }

  if (pLat1 === pLat2 && pLon1 === pLon2) {
    return 0.0;
  }

  const radLat1 = (pLat1 * Math.PI) / 180.0;
  const radLat2 = (pLat2 * Math.PI) / 180.0;
  const dLat = ((pLat2 - pLat1) * Math.PI) / 180.0;
  const dLon = ((pLon2 - pLon1) * Math.PI) / 180.0;

  const a =
    Math.sin(dLat / 2.0) * Math.sin(dLat / 2.0) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2.0) * Math.sin(dLon / 2.0);

  const c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0.0, 1.0 - a)));
  const distance = EARTH_RADIUS_KM * c;

  return Math.round(distance * 100.0) / 100.0;
}

function getHaversineSqlExpression(latParamIndex, lngParamIndex, latCol = 'lat', lngCol = 'lng') {
  return `
    ROUND((
      ${EARTH_RADIUS_KM} * acos(
        LEAST(1.0, GREATEST(-1.0,
          cos(radians(${latParamIndex})) * cos(radians(${latCol})) *
          cos(radians(${lngCol}) - radians(${lngParamIndex})) +
          sin(radians(${latParamIndex})) * sin(radians(${latCol}))
        ))
      )
    )::numeric, 2)
  `;
}

module.exports = {
  EARTH_RADIUS_KM,
  isValidCoordinate,
  calculateHaversineDistance,
  getHaversineSqlExpression,
};
