import { useState } from "react";
import { motion } from "framer-motion";
import { Plane, Train, Hotel, Search, Calendar, Users, ArrowLeftRight, MapPin } from "lucide-react";
import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const MOCK_FLIGHTS = [
  { id: 1, from: "Moscow", to: "Paris", airline: "Air France", departure: "08:30", arrival: "11:45", duration: "3h 15m", price: 320, stops: 0 },
  { id: 2, from: "Moscow", to: "Paris", airline: "Aeroflot", departure: "14:00", arrival: "17:30", duration: "3h 30m", price: 275, stops: 0 },
  { id: 3, from: "Moscow", to: "Paris", airline: "Turkish Airlines", departure: "23:15", arrival: "09:00", duration: "9h 45m", price: 189, stops: 1 },
];

const MOCK_HOTELS = [
  { id: 1, name: "Grand Hotel Paris", stars: 5, rating: 9.2, reviews: 1243, price: 280, image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=500" },
  { id: 2, name: "City Center Inn", stars: 3, rating: 8.5, reviews: 867, price: 95, image: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?q=80&w=500" },
  { id: 3, name: "Boutique Montmartre", stars: 4, rating: 8.9, reviews: 534, price: 165, image: "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?q=80&w=500" },
];

const MOCK_TRAINS = [
  { id: 1, from: "Moscow", to: "St. Petersburg", operator: "Sapsan", departure: "06:30", arrival: "10:00", duration: "3h 30m", price: 45, class: "Economy" },
  { id: 2, from: "Moscow", to: "St. Petersburg", operator: "Sapsan", departure: "12:00", arrival: "15:30", duration: "3h 30m", price: 75, class: "Business" },
  { id: 3, from: "Moscow", to: "St. Petersburg", operator: "Night Express", departure: "23:55", arrival: "08:40", duration: "8h 45m", price: 35, class: "Sleeper" },
];

const SearchField = ({ icon: Icon, placeholder, value, onChange }: any) => (
  <div className="relative flex-1">
    <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
    <Input
      className="pl-9 h-12 rounded-xl border-border bg-white"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);

const Booking = () => {
  const [activeTab, setActiveTab] = useState("flights");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState("");
  const [passengers, setPassengers] = useState("1");
  const [searched, setSearched] = useState(false);

  const handleSearch = () => setSearched(true);

  const swapFromTo = () => {
    const tmp = from;
    setFrom(to);
    setTo(tmp);
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      {/* Hero */}
      <section className="relative h-52 flex items-center justify-center overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1436491865332-7a61a109cc05?q=80&w=2000&auto=format&fit=crop"
          alt="Booking hero"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-black/50" />
        <div className="relative z-10 text-center">
          <h1 className="text-3xl font-bold text-white mb-2">Book Your Journey</h1>
          <p className="text-white/80">Flights, trains, and hotels — all in one place</p>
        </div>
      </section>

      <div className="container mx-auto px-4 -mt-6 pb-16">
        {/* Search Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-lg p-6 mb-8"
        >
          <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSearched(false); }}>
            <TabsList className="grid grid-cols-3 mb-6 bg-secondary rounded-xl">
              <TabsTrigger value="flights" className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                <Plane className="h-4 w-4" /> Flights
              </TabsTrigger>
              <TabsTrigger value="trains" className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                <Train className="h-4 w-4" /> Trains
              </TabsTrigger>
              <TabsTrigger value="hotels" className="flex items-center gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                <Hotel className="h-4 w-4" /> Hotels
              </TabsTrigger>
            </TabsList>

            <TabsContent value="flights" className="mt-0">
              <div className="flex flex-col md:flex-row gap-3 items-end">
                <SearchField icon={MapPin} placeholder="From city or airport" value={from} onChange={setFrom} />
                <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl flex-shrink-0" onClick={swapFromTo}>
                  <ArrowLeftRight className="h-4 w-4" />
                </Button>
                <SearchField icon={MapPin} placeholder="To city or airport" value={to} onChange={setTo} />
                <SearchField icon={Calendar} placeholder="Departure date" value={date} onChange={setDate} />
                <SearchField icon={Users} placeholder="Passengers" value={passengers} onChange={setPassengers} />
                <Button className="h-12 px-6 rounded-xl flex-shrink-0 gap-2" onClick={handleSearch}>
                  <Search className="h-4 w-4" /> Search
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="trains" className="mt-0">
              <div className="flex flex-col md:flex-row gap-3 items-end">
                <SearchField icon={MapPin} placeholder="From city or station" value={from} onChange={setFrom} />
                <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl flex-shrink-0" onClick={swapFromTo}>
                  <ArrowLeftRight className="h-4 w-4" />
                </Button>
                <SearchField icon={MapPin} placeholder="To city or station" value={to} onChange={setTo} />
                <SearchField icon={Calendar} placeholder="Travel date" value={date} onChange={setDate} />
                <SearchField icon={Users} placeholder="Passengers" value={passengers} onChange={setPassengers} />
                <Button className="h-12 px-6 rounded-xl flex-shrink-0 gap-2" onClick={handleSearch}>
                  <Search className="h-4 w-4" /> Search
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="hotels" className="mt-0">
              <div className="flex flex-col md:flex-row gap-3 items-end">
                <SearchField icon={MapPin} placeholder="Destination city" value={to} onChange={setTo} />
                <SearchField icon={Calendar} placeholder="Check-in" value={date} onChange={setDate} />
                <SearchField icon={Calendar} placeholder="Check-out" value={date} onChange={setDate} />
                <SearchField icon={Users} placeholder="Guests" value={passengers} onChange={setPassengers} />
                <Button className="h-12 px-6 rounded-xl flex-shrink-0 gap-2" onClick={handleSearch}>
                  <Search className="h-4 w-4" /> Search
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>

        {/* Results */}
        {searched && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <h2 className="text-lg font-semibold text-foreground">
              {activeTab === "hotels" ? "Available hotels" : `Available ${activeTab}`}
            </h2>

            {activeTab === "flights" && MOCK_FLIGHTS.map((flight) => (
              <div key={flight.id} className="bg-white rounded-2xl shadow-sm border border-border p-5 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Plane className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{flight.airline}</p>
                    <p className="text-sm text-muted-foreground">{flight.stops === 0 ? "Direct" : `${flight.stops} stop`}</p>
                  </div>
                </div>
                <div className="flex items-center gap-6 flex-1">
                  <div className="text-center">
                    <p className="text-xl font-bold text-foreground">{flight.departure}</p>
                    <p className="text-xs text-muted-foreground">{flight.from}</p>
                  </div>
                  <div className="flex-1 flex flex-col items-center gap-1">
                    <p className="text-xs text-muted-foreground">{flight.duration}</p>
                    <div className="w-full h-px bg-border relative">
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-primary" />
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="text-xl font-bold text-foreground">{flight.arrival}</p>
                    <p className="text-xs text-muted-foreground">{flight.to}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-2xl font-bold text-primary">${flight.price}</p>
                    <p className="text-xs text-muted-foreground">per person</p>
                  </div>
                  <Button className="rounded-xl">Book</Button>
                </div>
              </div>
            ))}

            {activeTab === "trains" && MOCK_TRAINS.map((train) => (
              <div key={train.id} className="bg-white rounded-2xl shadow-sm border border-border p-5 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Train className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{train.operator}</p>
                    <p className="text-sm text-muted-foreground">{train.class}</p>
                  </div>
                </div>
                <div className="flex items-center gap-6 flex-1">
                  <div className="text-center">
                    <p className="text-xl font-bold text-foreground">{train.departure}</p>
                    <p className="text-xs text-muted-foreground">{train.from}</p>
                  </div>
                  <div className="flex-1 flex flex-col items-center gap-1">
                    <p className="text-xs text-muted-foreground">{train.duration}</p>
                    <div className="w-full h-px bg-border relative">
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-primary" />
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="text-xl font-bold text-foreground">{train.arrival}</p>
                    <p className="text-xs text-muted-foreground">{train.to}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-2xl font-bold text-primary">${train.price}</p>
                    <p className="text-xs text-muted-foreground">per person</p>
                  </div>
                  <Button className="rounded-xl">Book</Button>
                </div>
              </div>
            ))}

            {activeTab === "hotels" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {MOCK_HOTELS.map((hotel) => (
                  <div key={hotel.id} className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
                    <img src={hotel.image} alt={hotel.name} className="w-full h-48 object-cover" />
                    <div className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="font-semibold text-foreground">{hotel.name}</h3>
                          <p className="text-xs text-yellow-500">{"★".repeat(hotel.stars)}</p>
                        </div>
                        <div className="bg-primary text-primary-foreground text-sm font-bold px-2 py-1 rounded-lg">
                          {hotel.rating}
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mb-3">{hotel.reviews} reviews</p>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xl font-bold text-foreground">${hotel.price}</p>
                          <p className="text-xs text-muted-foreground">per night</p>
                        </div>
                        <Button size="sm" className="rounded-xl">Book</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {!searched && (
          <div className="text-center py-16 text-muted-foreground">
            <Plane className="h-16 w-16 mx-auto mb-4 opacity-20" />
            <p className="text-lg">Search for flights, trains, or hotels above</p>
            <p className="text-sm mt-1">Enter your destination and dates to find the best options</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Booking;
