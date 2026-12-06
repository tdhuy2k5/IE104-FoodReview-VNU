/**
 * @typedef {object} Report
 * @property {number} id
 * @property {number} status
 */

/**
 * @typedef {Omit<Report, "status"> & object} MyReport
 * @property {number} reason
 * @property {string | null} [description]
 * @property {number | null} status
 * @property {string} createdAt
 * @property {string | null} [handledAt]
 * @property {string | null} [placeName]
 * @property {string | null} [placeSlug]
 * @property {boolean} reviewRemoved
 */

export {};
