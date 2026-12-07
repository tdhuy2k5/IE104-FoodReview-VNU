/**
 * @typedef {object} Area
 * @property {number} id
 * @property {string} name
 * @property {string} [description]
 * @property {number} [parentAreaId]
 * @property {number} placeCount
 */

/**
 * @typedef {object} Category
 * @property {number} id
 * @property {string} name
 * @property {string} slug
 * @property {string} [icon]
 * @property {number} placeCount
 */

/**
 * @typedef {object} Place
 * @property {number} id
 * @property {string} name
 * @property {string} slug
 * @property {string} [description]
 * @property {string} address
 * @property {number} areaId
 * @property {string} areaName
 * @property {number} categoryId
 * @property {string} categoryName
 * @property {number} priceMin
 * @property {number} priceMax
 * @property {string} [openingHours]
 * @property {string} [coverImageUrl]
 * @property {number} averageRating
 * @property {number} reviewCount
 * @property {number} status
 * @property {number | null} [latitude]
 * @property {number | null} [longitude]
 * @property {number | null} [distanceKm]
 * @property {string | null} [googleMapsUrl]
 * @property {boolean} [isDemo]
 * @property {string | null} [sourceUrl]
 */

/**
 * @typedef {Place & object} PlaceDetail
 * @property {boolean} isFavorite
 * @property {string | null} [photoSourceUrl]
 * @property {{ id: number; name: string; price: number; note?: string; priceSourceUrl?: string | null }[]} menuItems
 * @property {string | null} [priceRangeSourceUrl]
 * @property {string | null} [priceRangeNote]
 */

export {};
