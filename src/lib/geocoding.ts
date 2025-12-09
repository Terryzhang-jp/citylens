/**
 * 逆地理编码 - 将 GPS 坐标转换为地址
 * 使用 Nominatim (OpenStreetMap) API
 */

interface ReverseGeocodeResult {
  location: string
  city?: string
  country?: string
}

/**
 * 将经纬度坐标转换为可读地址
 * @param latitude 纬度
 * @param longitude 经度
 * @returns 地址信息
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult | null> {
  try {
    // 使用 Nominatim API（免费，无需 API key）
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?` +
        `format=json&lat=${latitude}&lon=${longitude}&zoom=16&accept-language=zh-CN`,
      {
        headers: {
          // Nominatim 要求提供 User-Agent
          'User-Agent': 'CityLens/1.0',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Geocoding failed: ${response.status}`)
    }

    const data = await response.json()

    if (data.error) {
      throw new Error(data.error)
    }

    // 提取地址组件
    const address = data.address || {}

    // 构建简洁的地点描述
    const parts: string[] = []

    // 国家
    const country = address.country

    // 城市（尝试多个字段）
    const city = address.city || address.town || address.municipality ||
                 address.county || address.state_district

    // 区域
    const district = address.suburb || address.neighbourhood ||
                     address.quarter || address.district

    // 街道
    const street = address.road || address.street

    // 构建地点字符串：城市 + 区域/街道
    if (city) {
      parts.push(city)
    }

    if (district) {
      parts.push(district)
    } else if (street) {
      parts.push(street)
    }

    // 如果没有足够信息，使用显示名称
    if (parts.length === 0 && data.display_name) {
      // 取显示名称的前两部分
      const displayParts = data.display_name.split(',').slice(0, 2)
      return {
        location: displayParts.join(' ').trim(),
        city,
        country,
      }
    }

    return {
      location: parts.join(' '),
      city,
      country,
    }
  } catch (error) {
    console.error('Reverse geocoding failed:', error)
    return null
  }
}
