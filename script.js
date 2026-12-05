const form = document.querySelector("#search-form");
const input = document.querySelector("#city-input");
const button = document.querySelector("#search-button");
const statusMessage = document.querySelector("#status");
const content = document.querySelector("#weather-content");
const forecastList = document.querySelector("#forecast-list");
let searchGeneration = 0;

const weatherTypes = {
  clear: { label: "Ясно", icon: "☀", scene: "weather-sun" },
  partlyCloudy: { label: "Переменная облачность", icon: "⛅", scene: "weather-cloudy" },
  cloudy: { label: "Облачно", icon: "☁", scene: "weather-cloudy" },
  fog: { label: "Туман", icon: "〰", scene: "weather-fog" },
  rain: { label: "Дождь", icon: "🌧", scene: "weather-rain" },
  snow: { label: "Снег", icon: "❄", scene: "weather-snow" },
  storm: { label: "Гроза", icon: "⛈", scene: "weather-storm" },
};

function getWeatherType(code) {
  if (code === 0) return weatherTypes.clear;
  if (code === 1 || code === 2) return weatherTypes.partlyCloudy;
  if (code === 3) return weatherTypes.cloudy;
  if (code === 45 || code === 48) return weatherTypes.fog;
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    return weatherTypes.rain;
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return weatherTypes.snow;
  if ([95, 96, 99].includes(code)) return weatherTypes.storm;
  return weatherTypes.cloudy;
}

function formatNumber(value) {
  return Math.round(value);
}

function getLocalDate(dateString, options) {
  return new Intl.DateTimeFormat("ru-RU", options).format(
    new Date(`${dateString}T12:00:00`),
  );
}

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-error", isError);
}

function renderForecast(days) {
  forecastList.replaceChildren();

  days.forEach((day) => {
    const type = getWeatherType(day.code);
    const row = document.createElement("article");
    row.className = "forecast-day";

    const dateLabel = document.createElement("div");
    const weekday = document.createElement("span");
    weekday.className = "forecast-day-name";
    weekday.textContent = getLocalDate(day.date, { weekday: "long" });
    const date = document.createElement("span");
    date.className = "forecast-day-date";
    date.textContent = getLocalDate(day.date, { day: "numeric", month: "long" });
    dateLabel.append(weekday, date);

    const icon = document.createElement("span");
    icon.className = `forecast-symbol${day.max <= 2 ? " is-cold" : ""}`;
    icon.setAttribute("aria-label", type.label);
    icon.textContent = type.icon;

    const temperatures = document.createElement("div");
    temperatures.className = "forecast-temperatures";
    const high = document.createElement("span");
    high.className = "forecast-high";
    high.textContent = `${formatNumber(day.max)}°`;
    const low = document.createElement("span");
    low.className = "forecast-low";
    low.textContent = `${formatNumber(day.min)}°`;
    temperatures.append(high, low);

    const extra = document.createElement("p");
    extra.className = "forecast-extra";
    extra.textContent = `${type.label} · осадки ${day.precipitation ?? 0}%`;

    row.append(dateLabel, icon, temperatures, extra);
    forecastList.append(row);
  });
}

function renderWeather(city, weather) {
  const { current, daily } = weather;
  const currentType = getWeatherType(current.weather_code);

  document.querySelector("#city-name").textContent = [city.name, city.admin1]
    .filter((name, index, names) => name && (index === 0 || name !== names[0]))
    .join(", ");
  document.querySelector("#current-date").textContent = getLocalDate(daily.time[0], {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const temperature = document.querySelector("#temperature");
  temperature.replaceChildren(document.createTextNode(String(formatNumber(current.temperature_2m))));
  const degree = document.createElement("span");
  degree.textContent = "°";
  temperature.append(degree);
  document.querySelector("#condition").textContent = currentType.label;
  document.querySelector("#feels-like").textContent =
    `Ощущается как ${formatNumber(current.apparent_temperature)}°`;
  document.querySelector("#humidity").textContent =
    `${formatNumber(current.relative_humidity_2m)}%`;
  document.querySelector("#wind").textContent =
    `${formatNumber(current.wind_speed_10m)} км/ч`;
  document.querySelector("#precipitation").textContent =
    `${formatNumber(current.precipitation)} мм`;

  const scene = document.querySelector("#weather-scene");
  scene.className = `weather-scene ${currentType.scene}${current.is_day ? "" : " is-night"}`;
  scene.setAttribute("aria-label", currentType.label);
  document.querySelector("#timezone-badge").textContent =
    current.is_day ? "☀ ДЕНЬ" : "☾ НОЧЬ";

  renderForecast(
    daily.time.slice(0, 3).map((date, index) => ({
      date,
      code: daily.weather_code[index],
      max: daily.temperature_2m_max[index],
      min: daily.temperature_2m_min[index],
      precipitation: daily.precipitation_probability_max[index],
    })),
  );
  content.classList.remove("is-loading");
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Ошибка сервера (${response.status})`);
  }
  return response.json();
}

async function searchCity(cityName) {
  const name = cityName.trim();
  if (!name) {
    input.focus();
    return;
  }

  const requestId = ++searchGeneration;
  button.disabled = true;
  setStatus("Ищем город и загружаем прогноз…");

  try {
    const geocodingUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geocodingUrl.search = new URLSearchParams({
      name,
      count: "1",
      language: "ru",
      format: "json",
    }).toString();

    const geocoding = await fetchJson(geocodingUrl);
    if (requestId !== searchGeneration) return;
    const city = geocoding.results?.[0];
    if (!city) {
      setStatus("Город не найден. Проверьте название и попробуйте ещё раз.", true);
      return;
    }

    const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
    forecastUrl.search = new URLSearchParams({
      latitude: String(city.latitude),
      longitude: String(city.longitude),
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      forecast_days: "3",
      timezone: "auto",
      wind_speed_unit: "kmh",
    }).toString();

    const weather = await fetchJson(forecastUrl);
    if (requestId !== searchGeneration) return;
    renderWeather(city, weather);
    input.value = city.name;
    setStatus("");
  } catch (error) {
    console.error("Не удалось загрузить погоду:", error);
    setStatus("Не удалось загрузить погоду. Проверьте подключение и попробуйте снова.", true);
  } finally {
    if (requestId === searchGeneration) button.disabled = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  searchCity(input.value);
});

searchCity("Москва");
