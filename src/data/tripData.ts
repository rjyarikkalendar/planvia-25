
export interface Event {
  id: number;
  name: string;
  adress: string;
  city_id: string;
  country_id: string;
  description: string;
  images: string[];
  latitude: number;
  langitude: number;
  created_at: string;
  region_id: string;
}

export interface Plan {
  id: number;
  name: string;
  created_at: string;
}

export interface TripData {
  events: Event[];
  plan: Plan;
}

export const tripData: TripData = {
  "events": [
    {
      "adress": "Barri Gòtic, 08002",
      "city_id": "Barcelona",
      "country_id": "Испания",
      "created_at": "2025-02-08T19:10:15.294330",
      "description": "Готический квартал (Barri Gòtic) — исторический центр Барселоны...",
      "id": 1,
      "images": [
        "https://upload.wikimedia.org/wikipedia/commons/3/3a/Barri_G%C3%B2tic_de_Barcelona.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/8/8e/Barri_G%C3%B2tic_Barcelona.jpg"
      ],
      "langitude": 2.1763,
      "latitude": 41.3839,
      "name": "Готический квартал",
      "region_id": ""
    },
    {
      "adress": "Pla de la Seu, s/n, 08002",
      "city_id": "Barcelona",
      "country_id": "Испания",
      "created_at": "2025-02-08T19:10:15.294330",
      "description": "Кафедральный собор Святого Креста и Святой Евлалии...",
      "id": 2,
      "images": [
        "https://upload.wikimedia.org/wikipedia/commons/1/1e/Catedral_de_la_Santa_Creu_i_Santa_Eul%C3%A0lia.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/4/4f/Barcelona_Cathedral_1.jpg"
      ],
      "langitude": 2.1765,
      "latitude": 41.384,
      "name": "Кафедральный собор Барселоны",
      "region_id": ""
    },
    {
      "adress": "Plaça del Pi, 7, 08002",
      "city_id": "Barcelona",
      "country_id": "Испания",
      "created_at": "2025-02-08T19:10:15.294330",
      "description": "Базилика Санта-Мария-дель-Пи — готическая церковь XIV века...",
      "id": 3,
      "images": [
        "https://upload.wikimedia.org/wikipedia/commons/9/9d/Santa_Maria_del_Pi_Barcelona.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/5/5f/Santa_Maria_del_Pi_2.jpg"
      ],
      "langitude": 2.173,
      "latitude": 41.3813,
      "name": "Храм Санта-Мария-дель-Пи",
      "region_id": ""
    },
    {
      "adress": "Passeig de Gràcia, 43, 08007",
      "city_id": "Barcelona",
      "country_id": "Испания",
      "created_at": "2025-02-08T19:10:15.294330",
      "description": "Дом Бальо — знаменитое здание, спроектированное Антонио Гауди...",
      "id": 4,
      "images": [
        "https://upload.wikimedia.org/wikipedia/commons/a/a7/Casa_Batll%C3%B3_%28Barcelona%29.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/2/2f/Casa_Batll%C3%B3_night.jpg"
      ],
      "langitude": 2.1649,
      "latitude": 41.3917,
      "name": "Дом Бальо",
      "region_id": ""
    },
    {
      "adress": "Passeig de Gràcia, 92, 08008",
      "city_id": "Barcelona",
      "country_id": "Испания",
      "created_at": "2025-02-08T19:10:15.294330",
      "description": "Дом Мила, также известный как Ла Педрера...",
      "id": 5,
      "images": [
        "https://upload.wikimedia.org/wikipedia/commons/5/5a/Casa_Mil%C3%A0_%28La_Pedrera%29.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/7/7f/Casa_Mil%C3%A0_rooftop.jpg"
      ],
      "langitude": 2.1622,
      "latitude": 41.3954,
      "name": "Дом Мила",
      "region_id": ""
    },
    {
      "adress": "Carrer de les Carolines, 20-26, 08012",
      "city_id": "Barcelona",
      "country_id": "Испания",
      "created_at": "2025-02-08T19:10:15.294330",
      "description": "Дом Висенс — первое значительное произведение Антонио Гауди...",
      "id": 6,
      "images": [
        "https://upload.wikimedia.org/wikipedia/commons/3/3d/Casa_Vicens_%28Barcelona%29.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/6/6f/Casa_Vicens_garden.jpg"
      ],
      "langitude": 2.1568,
      "latitude": 41.4036,
      "name": "Дом Висенс",
      "region_id": ""
    }
  ],
  "plan": {
    "created_at": "2025-02-08T19:54:53.785516",
    "id": 1,
    "name": "Test Plan"
  }
};

// Группируем события по дням (в данном случае первые 3 события - день 1, остальные - день 2)
export const eventsByDay = {
  1: tripData.events.slice(0, 3),
  2: tripData.events.slice(3)
};
