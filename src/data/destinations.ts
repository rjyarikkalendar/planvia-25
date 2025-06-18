
export interface City {
  id: string;
  name: {
    en: string;
    es: string;
    ru: string;
  };
}

export interface Country {
  id: string;
  name: {
    en: string;
    es: string;
    ru: string;
  };
  cities: City[];
}

export interface Continent {
  id: string;
  name: {
    en: string;
    es: string;
    ru: string;
  };
  countries: Country[];
}

export const destinations: Continent[] = [
  {
    id: "europe",
    name: { en: "Europe", es: "Europa", ru: "Европа" },
    countries: [
      {
        id: "france",
        name: { en: "France", es: "Francia", ru: "Франция" },
        cities: [
          { id: "paris", name: { en: "Paris", es: "París", ru: "Париж" } },
          { id: "lyon", name: { en: "Lyon", es: "Lyon", ru: "Лион" } },
          { id: "marseille", name: { en: "Marseille", es: "Marsella", ru: "Марсель" } },
          { id: "nice", name: { en: "Nice", es: "Niza", ru: "Ницца" } }
        ]
      },
      {
        id: "italy",
        name: { en: "Italy", es: "Italia", ru: "Италия" },
        cities: [
          { id: "rome", name: { en: "Rome", es: "Roma", ru: "Рим" } },
          { id: "milan", name: { en: "Milan", es: "Milán", ru: "Милан" } },
          { id: "florence", name: { en: "Florence", es: "Florencia", ru: "Флоренция" } },
          { id: "venice", name: { en: "Venice", es: "Venecia", ru: "Венеция" } }
        ]
      },
      {
        id: "spain",
        name: { en: "Spain", es: "España", ru: "Испания" },
        cities: [
          { id: "madrid", name: { en: "Madrid", es: "Madrid", ru: "Мадрид" } },
          { id: "barcelona", name: { en: "Barcelona", es: "Barcelona", ru: "Барселона" } },
          { id: "seville", name: { en: "Seville", es: "Sevilla", ru: "Севилья" } },
          { id: "valencia", name: { en: "Valencia", es: "Valencia", ru: "Валенсия" } }
        ]
      },
      {
        id: "germany",
        name: { en: "Germany", es: "Alemania", ru: "Германия" },
        cities: [
          { id: "berlin", name: { en: "Berlin", es: "Berlín", ru: "Берлин" } },
          { id: "munich", name: { en: "Munich", es: "Múnich", ru: "Мюнхен" } },
          { id: "hamburg", name: { en: "Hamburg", es: "Hamburgo", ru: "Гамбург" } },
          { id: "cologne", name: { en: "Cologne", es: "Colonia", ru: "Кёльн" } }
        ]
      }
    ]
  },
  {
    id: "asia",
    name: { en: "Asia", es: "Asia", ru: "Азия" },
    countries: [
      {
        id: "japan",
        name: { en: "Japan", es: "Japón", ru: "Япония" },
        cities: [
          { id: "tokyo", name: { en: "Tokyo", es: "Tokio", ru: "Токио" } },
          { id: "osaka", name: { en: "Osaka", es: "Osaka", ru: "Осака" } },
          { id: "kyoto", name: { en: "Kyoto", es: "Kioto", ru: "Киото" } },
          { id: "hiroshima", name: { en: "Hiroshima", es: "Hiroshima", ru: "Хиросима" } }
        ]
      },
      {
        id: "thailand",
        name: { en: "Thailand", es: "Tailandia", ru: "Таиланд" },
        cities: [
          { id: "bangkok", name: { en: "Bangkok", es: "Bangkok", ru: "Бангкок" } },
          { id: "phuket", name: { en: "Phuket", es: "Phuket", ru: "Пхукет" } },
          { id: "chiang_mai", name: { en: "Chiang Mai", es: "Chiang Mai", ru: "Чианг Май" } }
        ]
      },
      {
        id: "china",
        name: { en: "China", es: "China", ru: "Китай" },
        cities: [
          { id: "beijing", name: { en: "Beijing", es: "Pekín", ru: "Пекин" } },
          { id: "shanghai", name: { en: "Shanghai", es: "Shanghái", ru: "Шанхай" } },
          { id: "guangzhou", name: { en: "Guangzhou", es: "Cantón", ru: "Гуанчжоу" } }
        ]
      }
    ]
  },
  {
    id: "americas",
    name: { en: "Americas", es: "Américas", ru: "Америка" },
    countries: [
      {
        id: "usa",
        name: { en: "United States", es: "Estados Unidos", ru: "США" },
        cities: [
          { id: "new_york", name: { en: "New York", es: "Nueva York", ru: "Нью-Йорк" } },
          { id: "los_angeles", name: { en: "Los Angeles", es: "Los Ángeles", ru: "Лос-Анджелес" } },
          { id: "chicago", name: { en: "Chicago", es: "Chicago", ru: "Чикаго" } },
          { id: "miami", name: { en: "Miami", es: "Miami", ru: "Майами" } }
        ]
      },
      {
        id: "brazil",
        name: { en: "Brazil", es: "Brasil", ru: "Бразилия" },
        cities: [
          { id: "rio_de_janeiro", name: { en: "Rio de Janeiro", es: "Río de Janeiro", ru: "Рио-де-Жанейро" } },
          { id: "sao_paulo", name: { en: "São Paulo", es: "São Paulo", ru: "Сан-Паулу" } },
          { id: "salvador", name: { en: "Salvador", es: "Salvador", ru: "Салвадор" } }
        ]
      },
      {
        id: "canada",
        name: { en: "Canada", es: "Canadá", ru: "Канада" },
        cities: [
          { id: "toronto", name: { en: "Toronto", es: "Toronto", ru: "Торонто" } },
          { id: "vancouver", name: { en: "Vancouver", es: "Vancouver", ru: "Ванкувер" } },
          { id: "montreal", name: { en: "Montreal", es: "Montreal", ru: "Монреаль" } }
        ]
      }
    ]
  },
  {
    id: "africa",
    name: { en: "Africa", es: "África", ru: "Африка" },
    countries: [
      {
        id: "south_africa",
        name: { en: "South Africa", es: "Sudáfrica", ru: "Южная Африка" },
        cities: [
          { id: "cape_town", name: { en: "Cape Town", es: "Ciudad del Cabo", ru: "Кейптаун" } },
          { id: "johannesburg", name: { en: "Johannesburg", es: "Johannesburgo", ru: "Йоханнесбург" } }
        ]
      },
      {
        id: "egypt",
        name: { en: "Egypt", es: "Egipto", ru: "Египет" },
        cities: [
          { id: "cairo", name: { en: "Cairo", es: "El Cairo", ru: "Каир" } },
          { id: "alexandria", name: { en: "Alexandria", es: "Alejandría", ru: "Александрия" } }
        ]
      }
    ]
  },
  {
    id: "oceania",
    name: { en: "Oceania", es: "Oceanía", ru: "Океания" },
    countries: [
      {
        id: "australia",
        name: { en: "Australia", es: "Australia", ru: "Австралия" },
        cities: [
          { id: "sydney", name: { en: "Sydney", es: "Sídney", ru: "Сидней" } },
          { id: "melbourne", name: { en: "Melbourne", es: "Melbourne", ru: "Мельбурн" } },
          { id: "brisbane", name: { en: "Brisbane", es: "Brisbane", ru: "Брисбен" } }
        ]
      },
      {
        id: "new_zealand",
        name: { en: "New Zealand", es: "Nueva Zelanda", ru: "Новая Зеландия" },
        cities: [
          { id: "auckland", name: { en: "Auckland", es: "Auckland", ru: "Окленд" } },
          { id: "wellington", name: { en: "Wellington", es: "Wellington", ru: "Веллингтон" } }
        ]
      }
    ]
  }
];
