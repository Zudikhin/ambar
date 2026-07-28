
  // ==== метка на карте (обычная и активная — только цвет заливки отличается) ====
const MARKER_COLOR_DEFAULT = "#E61900";
const MARKER_COLOR_ACTIVE  = "#FFE500";

function buildMarkerSvg(color) {
  return `<svg width="30" height="31" viewBox="0 0 30 31" fill="none" xmlns="http://www.w3.org/2000/svg">
<path fill-rule="evenodd" clip-rule="evenodd" d="M10.2208 26.0858L8.69376 30.2319H0L10.1068 0H29.681L29.738 30.2319H22.8115V26.3043L10.2208 26.0858ZM13.4214 16.5681H18.1123L18.0838 20.2611H12.1794L13.4214 16.5681ZM18.1123 7.67327H16.4102L13.9915 14.7802H18.1123V7.67327ZM19.1344 7.67327H22.8115V14.7802H19.1344V7.67327ZM22.8115 16.5681H19.1344V20.2611H22.8115V16.5681Z" fill="${color}"/>
</svg>`;
}
const iconDefault = "data:image/svg+xml;utf8," + encodeURIComponent(buildMarkerSvg(MARKER_COLOR_DEFAULT));
const iconActive  = "data:image/svg+xml;utf8," + encodeURIComponent(buildMarkerSvg(MARKER_COLOR_ACTIVE));

// ==== сбор данных о магазинах из уже готовой HTML-разметки сайдбара ====
const storeEls = Array.from(document.querySelectorAll(".map_block_sidebar_group_body_item"));
const stores = storeEls.map(el => ({
  el,
  city: el.closest(".map_block_sidebar_group").querySelector(".city-title").textContent.trim(),
  address: el.querySelector(".store-address").textContent.trim(),
  coords: [parseFloat(el.dataset.lat), parseFloat(el.dataset.lng)]
}));

let map;
let placemarks = [];
let activeIndex = null;
let userCoords = null;
let drawnRoute = null;
const routeCache = {}; // index -> ymaps route object от userCoords (кэш для расстояния в баллуне)

// область поиска подсказок — bounding box по всем адресам магазинов + запас в градусах.
// Без этого geocode ищет по всему миру и подставляет нерелевантные совпадения
// (например "Артема 38" может найтись в любом городе, а не рядом с вашими магазинами)
let storesBoundedBy = null;

function computeStoresBoundedBy(padding = 3) {
  const lats = stores.map(s => s.coords[0]);
  const lngs = stores.map(s => s.coords[1]);
  return [
    [Math.min(...lats) - padding, Math.min(...lngs) - padding],
    [Math.max(...lats) + padding, Math.max(...lngs) + padding]
  ];
}

ymaps.ready(init);

function init() {
  storesBoundedBy = computeStoresBoundedBy();

  map = new ymaps.Map("map", {
    center: [45.0, 34.0],
    zoom: 7,
    controls: ["zoomControl", "geolocationControl"]
  });

  stores.forEach((store, index) => {
    const placemark = new ymaps.Placemark(store.coords, {
      balloonContentHeader: store.city,
      balloonContentBody: balloonHtml(index, null)
    }, {
      iconLayout: "default#image",
      iconImageHref: iconDefault,
      iconImageSize: [30, 31],
      iconImageOffset: [-15, -31]
    });

    placemark.events.add("balloonopen", () => {
      ensureDistance(index);
    });

    placemarks.push(placemark);
    map.geoObjects.add(placemark);

    store.el.addEventListener("click", () => selectStore(index));
  });

  // определяем геолокацию пользователя один раз при загрузке
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      pos => { userCoords = [pos.coords.latitude, pos.coords.longitude]; },
      () => { userCoords = null; }
    );
  }

  initRouteModalHandlers();
}

// содержимое балуна
function balloonHtml(index, distanceText) {
  const store = stores[index];
  const distanceBlock = distanceText
    ? `<div class="balloon-distance">${distanceText}</div>`
    : `<div class="balloon-distance">Расстояние: вычисляется…</div>`;

  return `
    <div class="balloon">
      <div class="balloon-address">${store.address}</div>
      ${distanceBlock}
      <button class="balloon-route-btn" onclick="openRouteModal(${index})">Проложить маршрут</button>
    </div>
  `;
}

// выбор точки — с карты или из сайдбара
function selectStore(index) {
  if (activeIndex !== null && placemarks[activeIndex]) {
    placemarks[activeIndex].options.set("iconImageHref", iconDefault);
  }
  placemarks[index].options.set("iconImageHref", iconActive);
  activeIndex = index;

  document.querySelectorAll(".map_block_sidebar_group_body_item").forEach(el => el.classList.remove("active"));
  stores[index].el.classList.add("active");
  stores[index].el.scrollIntoView({ block: "nearest", behavior: "smooth" });

  map.setCenter(stores[index].coords, 15, { duration: 400 });
  placemarks[index].balloon.open();
}

// получить/вычислить маршрут от текущей геопозиции (только для отображения расстояния в баллуне)
function ensureDistance(index) {
  if (!userCoords) {
    placemarks[index].properties.set(
      "balloonContentBody",
      balloonHtml(index, "Не удалось определить ваше местоположение")
    );
    return;
  }
  getRoute(index).then(route => {
    const km = (route.getLength() / 1000).toFixed(1);
    placemarks[index].properties.set(
      "balloonContentBody",
      balloonHtml(index, `≈ ${km} км от вас (по маршруту)`)
    );
  }).catch(() => {
    placemarks[index].properties.set(
      "balloonContentBody",
      balloonHtml(index, "Не удалось построить маршрут")
    );
  });
}

function getRoute(index) {
  if (routeCache[index]) return Promise.resolve(routeCache[index]);
  return ymaps.route([userCoords, stores[index].coords]).then(route => {
    routeCache[index] = route;
    return route;
  });
}

// ============================================================
// ==== Модальное окно "Откуда / Куда" с подсказками адресов ====
// ==== Подсказки строятся через ymaps.geocode (тот же сервис, ====
// ==== что уже используется для reverse-геокодирования выше)  ====
// ============================================================

let routeModalTargetIndex = null;
let fromCoords = null; // координаты выбранного адреса "откуда"
let geocodeDebounceTimer = null;

function openRouteModal(index) {
  routeModalTargetIndex = index;

  const fromInput = document.getElementById("route-from-input");
  const toInput = document.getElementById("route-to-input");
  const errorEl = document.getElementById("route-modal-error");
  const suggestionsEl = document.getElementById("route-from-suggestions");

  errorEl.textContent = "";
  toInput.value = stores[index].address;
  suggestionsEl.classList.remove("open");
  suggestionsEl.innerHTML = "";
  fromCoords = null;

  if (userCoords) {
    fromInput.value = "Определяем ваш адрес…";
    fromInput.disabled = true;
    fromCoords = userCoords; // сразу считаем валидными координатами

    ymaps.geocode(userCoords, { boundedBy: storesBoundedBy }).then(res => {
      const nearest = res.geoObjects.get(0);
      fromInput.disabled = false;
      if (nearest) {
        fromInput.value = nearest.getAddressLine();
      } else {
        fromInput.value = "";
        fromCoords = null;
      }
    }).catch(() => {
      fromInput.disabled = false;
      fromInput.value = "";
      fromCoords = null;
    });
  } else {
    fromInput.value = "";
    fromInput.disabled = false;
  }

  document.getElementById("route-modal-overlay").classList.add("open");
  fromInput.focus();
}

function closeRouteModal() {
  document.getElementById("route-modal-overlay").classList.remove("open");
  document.getElementById("route-from-suggestions").classList.remove("open");
  routeModalTargetIndex = null;
}

function initRouteModalHandlers() {
  const fromInputEl = document.getElementById("route-from-input");
  const suggestionsListEl = document.getElementById("route-from-suggestions");
  const overlayEl = document.getElementById("route-modal-overlay");

  if (!fromInputEl || !suggestionsListEl || !overlayEl) {
    console.error("Route modal: не найдены нужные элементы в DOM — проверьте, что HTML-разметка модалки добавлена на страницу");
    return;
  }

  fromInputEl.addEventListener("input", () => {
    fromCoords = null; // как только пользователь трогает поле — старые координаты не валидны
    const query = fromInputEl.value.trim();

    clearTimeout(geocodeDebounceTimer);

    if (query.length < 3) {
      suggestionsListEl.classList.remove("open");
      suggestionsListEl.innerHTML = "";
      return;
    }

    geocodeDebounceTimer = setTimeout(() => {
      ymaps.geocode(query, {
        results: 5,
        boundedBy: storesBoundedBy,
        strictBounds: true // жёсткое ограничение — не просто "предпочтение", а фильтр
      }).then(res => {
        const geoObjects = res.geoObjects;
        const count = geoObjects.getLength();

        if (!count) {
          suggestionsListEl.classList.remove("open");
          suggestionsListEl.innerHTML = "";
          return;
        }

        const items = [];
        for (let i = 0; i < count; i++) {
          const obj = geoObjects.get(i);
          items.push({
            text: obj.getAddressLine(),
            coords: obj.geometry.getCoordinates()
          });
        }

        suggestionsListEl.innerHTML = items
          .map((item, i) => `<li data-index="${i}">${item.text}</li>`)
          .join("");
        suggestionsListEl.classList.add("open");
        suggestionsListEl._items = items;
      }).catch(err => {
        console.error("ymaps.geocode error:", err);
        suggestionsListEl.classList.remove("open");
      });
    }, 300); // debounce, чтобы не дёргать geocode на каждый символ
  });

  // выбор подсказки из списка — координаты уже есть, повторный запрос не нужен
  suggestionsListEl.addEventListener("click", e => {
    const li = e.target.closest("li");
    if (!li) return;

    const items = suggestionsListEl._items;
    const chosen = items[Number(li.dataset.index)];

    fromInputEl.value = chosen.text;
    fromCoords = chosen.coords;
    suggestionsListEl.classList.remove("open");
  });

  // закрытие списка подсказок при клике вне поля
  document.addEventListener("click", e => {
    if (!e.target.closest(".route-modal__autocomplete")) {
      suggestionsListEl.classList.remove("open");
    }
  });

  // закрытие модалки по клику на подложку
  overlayEl.addEventListener("click", e => {
    if (e.target.id === "route-modal-overlay") closeRouteModal();
  });
}

// ==== построение маршрута по выбранным координатам ====
function confirmBuildRoute() {
  const index = routeModalTargetIndex;
  if (index === null) return;

  const submitBtn = document.querySelector(".route-modal__submit");
  const errorEl = document.getElementById("route-modal-error");

  if (!fromCoords) {
    errorEl.textContent = "Выберите адрес из списка подсказок";
    return;
  }

  errorEl.textContent = "";
  submitBtn.disabled = true;

  ymaps.route([fromCoords, stores[index].coords])
    .then(route => {
      if (drawnRoute) map.geoObjects.remove(drawnRoute);
      drawnRoute = route;
      map.geoObjects.add(route);
      map.setBounds(route.getPaths().getBounds(), { checkZoomRange: true, duration: 400 });
      submitBtn.disabled = false;
      closeRouteModal();
    })
    .catch(err => {
      console.error("ymaps.route error:", err);
      submitBtn.disabled = false;
      errorEl.textContent = "Не удалось построить маршрут";
    });
}



// поиск 

document.addEventListener('DOMContentLoaded', function () {
  const searchInput = document.querySelector('.map_search input');
  const searchButton = document.querySelector('.map_search button');
  const groups = document.querySelectorAll('.map_block_sidebar_group');

  function normalize(str) {
    return str.toLowerCase().trim();
  }

  function filterSidebar() {
    const query = normalize(searchInput.value);

    groups.forEach(function (group) {
      const cityTitle = group.querySelector('.city-title');
      const cityText = normalize(cityTitle ? cityTitle.textContent : '');
      const items = group.querySelectorAll('.map_block_sidebar_group_body_item');

      let groupHasMatch = false;

      // Если строка поиска пустая — показываем всё
      if (query === '') {
        group.classList.remove('hidden');
        items.forEach(function (item) {
          item.classList.remove('hidden');
        });
        return;
      }

      // Совпадение по названию города — показываем всю группу целиком
      const cityMatches = cityText.includes(query);

      items.forEach(function (item) {
        const addressEl = item.querySelector('.store-address');
        const addressText = normalize(addressEl ? addressEl.textContent : '');
        const itemMatches = cityMatches || addressText.includes(query);

        if (itemMatches) {
          item.classList.remove('hidden');
          groupHasMatch = true;
        } else {
          item.classList.add('hidden');
        }
      });

      if (groupHasMatch) {
        group.classList.remove('hidden');
      } else {
        group.classList.add('hidden');
      }
    });
  }

  // Поиск по мере ввода
  searchInput.addEventListener('input', filterSidebar);

  // Поиск по клику на кнопку
  searchButton.addEventListener('click', function (e) {
    e.preventDefault();
    filterSidebar();
  });

  // Поиск по нажатию Enter
  searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      filterSidebar();
    }
  });
});
