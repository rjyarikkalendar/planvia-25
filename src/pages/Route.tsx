
import { useState } from 'react';
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ChevronLeft, Settings2, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import RouteMap from "@/components/RouteMap";
import { eventsByDay } from "@/data/tripData";

const Route = () => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [optimizedRoute, setOptimizedRoute] = useState(true);
  const [bottomSheetState, setBottomSheetState] = useState<'expanded' | 'partial' | 'minimal'>('partial');
  const location = useLocation();

  const selectedDayEvents = eventsByDay[selectedDay as keyof typeof eventsByDay];

  const getBottomSheetHeight = () => {
    switch (bottomSheetState) {
      case 'expanded':
        return 'calc(100vh - 125px)';
      case 'partial':
        return '60vh';
      case 'minimal':
        return '80px';
    }
  };

  const getMapHeight = () => {
    switch (bottomSheetState) {
      case 'expanded':
        return '125px';
      case 'partial':
        return '40vh';
      case 'minimal':
        return 'calc(100vh - 80px)';
    }
  };

  const toggleBottomSheet = () => {
    const states: ('expanded' | 'partial' | 'minimal')[] = ['expanded', 'partial', 'minimal'];
    const currentIndex = states.indexOf(bottomSheetState);
    const nextIndex = (currentIndex + 1) % states.length;
    setBottomSheetState(states[nextIndex]);
  };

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
            <h1 className="text-xl font-medium text-black">Барселона</h1>
          </div>
          <Button variant="ghost" size="icon" className="text-black">
            <Settings2 className="h-5 w-5" />
          </Button>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <nav className="tabs-wrapper">
            <Link 
              to="/" 
              className={cn(
                "tab-item",
                location.pathname === "/" && "active"
              )}
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname === "/" 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                План
              </Button>
            </Link>
            <Link 
              to="/route" 
              className={cn(
                "tab-item ml-4",
                location.pathname === "/route" && "active"
              )}
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname === "/route" 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                Маршрут
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <div style={{ height: getMapHeight() }} className="transition-all duration-300">
        <RouteMap 
          locations={selectedDayEvents.map(event => ({
            lat: event.latitude,
            lng: event.langitude,
            title: event.name,
            address: event.adress,
            duration: "30 мин",
            distance: "1.2 км",
            type: "walking"
          }))}
          selectedDay={selectedDay} 
        />
      </div>

      <Button
        variant="default"
        className="fixed left-1/2 transform -translate-x-1/2 z-30 bg-white text-black hover:bg-gray-100 shadow-md"
        style={{ 
          bottom: bottomSheetState === 'expanded' ? 'calc(100vh - 145px)' : 
                 bottomSheetState === 'partial' ? 'calc(60vh - 20px)' : '60px'
        }}
        onClick={toggleBottomSheet}
      >
        <span className="mr-2">Детали маршрута</span>
        {bottomSheetState === 'minimal' ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </Button>

      <motion.div 
        className="fixed bottom-0 left-0 right-0 bg-white rounded-t-xl shadow-lg z-20"
        style={{ 
          height: getBottomSheetHeight(),
          transition: 'height 0.3s ease-in-out'
        }}
      >
        <div className="container mx-auto px-4 pt-4 h-full overflow-hidden">
          <div className="flex gap-2 mb-4">
            {Object.keys(eventsByDay).map((day) => (
              <Button
                key={day}
                variant={selectedDay === Number(day) ? "default" : "outline"}
                className={`flex-1 ${
                  selectedDay === Number(day) ? "bg-[#FF7F51] text-white" : "text-[#8B8B8B]"
                }`}
                onClick={() => setSelectedDay(Number(day))}
              >
                {`${day.toString().padStart(2, '0')} день`}
              </Button>
            ))}
          </div>

          <div className="h-full overflow-auto pb-4">
            <div className="flex items-center gap-6 py-2 border-t border-gray-200">
              <div className="flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path d="M13 4L7 10L13 16" stroke="#8B8B8B" strokeWidth="2"/>
                </svg>
                <span className="text-[#8B8B8B]">Ты</span>
                <span className="text-[#8B8B8B]">4 км</span>
              </div>
              <div className="flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path d="M4 10H16M16 10L11 5M16 10L11 15" stroke="#8B8B8B" strokeWidth="2"/>
                </svg>
                <span className="text-[#8B8B8B]">20 мин</span>
              </div>
              <div className="flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path d="M15 15L5 5M5 5V15M5 5H15" stroke="#8B8B8B" strokeWidth="2"/>
                </svg>
                <span className="text-[#8B8B8B]">30 мин</span>
              </div>
              <div className="flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="7" stroke="#8B8B8B" strokeWidth="2"/>
                  <path d="M10 6V10L13 13" stroke="#8B8B8B" strokeWidth="2"/>
                </svg>
                <span className="text-[#8B8B8B]">1 ч</span>
              </div>
            </div>

            <div className="overflow-auto h-[calc(100%-120px)]">
              <div className="flex items-center justify-between py-2 border-t border-gray-200">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 rounded-full bg-[#FF7F51]" />
                  <span className="text-sm text-[#8B8B8B]">Оптимальный маршрут</span>
                </div>
                <div className="w-11 h-6 rounded-full bg-[#FF7F51] relative">
                  <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full" />
                </div>
              </div>

              <div className="flex items-center gap-2 py-2 border-t border-gray-200">
                <div className="h-4 w-4 rounded-full border-2 border-[#8B8B8B]" />
                <span className="text-sm text-[#8B8B8B]">Мое местоположение</span>
                <span className="text-xs text-[#8B8B8B]">(построить маршрут от меня)</span>
              </div>

              <div className="space-y-2">
                {selectedDayEvents.map((event, index) => (
                  <div key={event.id} className="flex gap-3 py-2">
                    <div className="flex flex-col items-center">
                      <div className="w-2 h-2 rounded-full bg-[#FF7F51]" />
                      {index < selectedDayEvents.length - 1 && (
                        <div className="w-0.5 h-full bg-gray-200" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium">1.2 км</span>
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                          <path d="M8 3L4 7L8 11L12 7L8 3Z" fill="#8B8B8B"/>
                        </svg>
                        <span className="text-sm text-[#8B8B8B]">30 мин</span>
                      </div>
                      <h3 className="font-medium mb-1">{event.name}</h3>
                      <p className="text-sm text-[#8B8B8B]">{event.adress}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Route;
