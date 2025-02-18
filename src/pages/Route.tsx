
import { useState } from 'react';
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronLeft, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import RouteMap from "@/components/RouteMap";

const mockDaysLocations = {
  1: [
    { lat: 55.7539, lng: 37.6208, title: "Красная площадь" },
    { lat: 55.7600, lng: 37.6186, title: "Большой театр" },
    { lat: 55.7614, lng: 37.6089, title: "Цветной бульвар" }
  ],
  2: [
    { lat: 55.7525, lng: 37.6231, title: "Парк Зарядье" },
    { lat: 55.7473, lng: 37.6051, title: "Третьяковская галерея" },
    { lat: 55.7417, lng: 37.6179, title: "Музеон" }
  ],
  3: [
    { lat: 55.7520, lng: 37.5856, title: "Московский зоопарк" },
    { lat: 55.7578, lng: 37.5911, title: "Планетарий" },
    { lat: 55.7631, lng: 37.5955, title: "Патриаршие пруды" }
  ]
};

const Route = () => {
  const [selectedDay, setSelectedDay] = useState(1);

  return (
    <div className="min-h-screen bg-[#F1F5FB]">
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="icon" className="text-black">
                <ChevronLeft className="h-5 w-5" />
              </Button>
            </Link>
            <h1 className="text-xl font-medium text-black">Москва</h1>
          </div>
          <Button variant="ghost" size="icon" className="text-black">
            <Settings2 className="h-5 w-5" />
          </Button>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <div className="flex gap-4">
            <Link to="/">
              <Button variant="link" className="text-[#8B8B8B] px-0 font-medium hover:text-[#FF7F51]">
                План
              </Button>
            </Link>
            <Button
              variant="link"
              className="text-[#FF7F51] border-b-2 border-[#FF7F51] px-0 font-medium"
            >
              Маршрут
            </Button>
          </div>
        </div>
      </header>

      <div className="h-[calc(100vh-8rem)]">
        <RouteMap 
          locations={mockDaysLocations[selectedDay as keyof typeof mockDaysLocations]} 
          selectedDay={selectedDay} 
        />
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white p-4">
        <div className="flex gap-2 mb-4">
          {[1, 2, 3].map((day) => (
            <Button
              key={day}
              variant={selectedDay === day ? "default" : "outline"}
              className={`flex-1 ${
                selectedDay === day ? "bg-[#FF7F51] text-white" : "text-[#8B8B8B]"
              }`}
              onClick={() => setSelectedDay(day)}
            >
              {`${day.toString().padStart(2, '0')} день`}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Route;
