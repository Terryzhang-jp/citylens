/**
 * 地理编码服务
 * 使用 Nominatim (OpenStreetMap) API
 */

interface ReverseGeocodeResult {
  location: string
  city?: string
  country?: string
}

interface ForwardGeocodeResult {
  latitude: number
  longitude: number
  displayName: string
}

interface BrowserLocationResult {
  latitude: number
  longitude: number
  accuracy: number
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

/**
 * 正向地理编码 - 将地址文本转换为 GPS 坐标
 * @param address 地址文本
 * @returns 坐标信息
 */
export async function forwardGeocode(
  address: string
): Promise<ForwardGeocodeResult | null> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?` +
        `format=json&q=${encodeURIComponent(address)}&limit=1&accept-language=zh-CN`,
      {
        headers: {
          'User-Agent': 'CityLens/1.0',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Geocoding failed: ${response.status}`)
    }

    const data = await response.json()

    if (!data || data.length === 0) {
      return null
    }

    const result = data[0]
    return {
      latitude: parseFloat(result.lat),
      longitude: parseFloat(result.lon),
      displayName: result.display_name,
    }
  } catch (error) {
    console.error('Forward geocoding failed:', error)
    return null
  }
}

/**
 * 获取浏览器当前位置
 * @param options 定位选项
 * @returns 位置信息
 */
export function getBrowserLocation(
  options?: PositionOptions
): Promise<BrowserLocationResult> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('浏览器不支持定位功能'))
      return
    }

    const positionOptions: PositionOptions = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    }

    if (options) {
      Object.assign(positionOptions, options)
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        })
      },
      (error) => {
        switch (error.code) {
          case error.PERMISSION_DENIED:
            reject(new Error('定位权限被拒绝，请在浏览器设置中允许定位'))
            break
          case error.POSITION_UNAVAILABLE:
            reject(new Error('无法获取位置信息'))
            break
          case error.TIMEOUT:
            reject(new Error('定位超时，请重试'))
            break
          default:
            reject(new Error('定位失败'))
        }
      },
      positionOptions
    )
  })
}
