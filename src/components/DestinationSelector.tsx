
import { useState } from "react";
import { useLanguage } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { destinations, Continent, Country, City } from "@/data/destinations";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";

export type LocationType = 'continent' | 'country' | 'city';

export interface DestinationLocation {
  type?: LocationType;
  city?: string;
  country?: string;
  continent?: string;
}

interface SelectedDestination {
  type: 'continent' | 'country' | 'city';
  continentId?: string;
  countryId?: string;
  cityId?: string;
  displayName: string;
  location: DestinationLocation;
}

interface DestinationSelectorProps {
  selectedDestinations: string[];
  onDestinationChange: (destinations: string[], location?: DestinationLocation) => void;
}

export const DestinationSelector = ({ selectedDestinations, onDestinationChange }: DestinationSelectorProps) => {
  const { language } = useLanguage();
  const [selectedContinent, setSelectedContinent] = useState<string>("");
  const [selectedCountry, setSelectedCountry] = useState<string>("");
  const [selectedCity, setSelectedCity] = useState<string>("");
  
  const [addedDestinations, setAddedDestinations] = useState<SelectedDestination[]>([]);

  const getCurrentContinent = (): Continent | undefined => {
    return destinations.find(c => c.id === selectedContinent);
  };

  const getCurrentCountry = (): Country | undefined => {
    const continent = getCurrentContinent();
    return continent?.countries.find(c => c.id === selectedCountry);
  };

  const handleAddDestination = () => {
    let newDestination: SelectedDestination | null = null;

    if (selectedCity && selectedCountry && selectedContinent) {
      const continent = getCurrentContinent();
      const country = getCurrentCountry();
      const city = country?.cities.find(c => c.id === selectedCity);
      
      if (city && country && continent) {
        newDestination = {
          type: 'city',
          continentId: selectedContinent,
          countryId: selectedCountry,
          cityId: selectedCity,
          displayName: `${city.name[language] || city.name.en}, ${country.name[language] || country.name.en}`,
          location: {
            type: 'city',
            city: city.name.en,
            country: country.name.en,
            continent: continent.name.en,
          }
        };
      }
    } else if (selectedCountry && selectedContinent) {
      const continent = getCurrentContinent();
      const country = getCurrentCountry();
      
      if (country && continent) {
        newDestination = {
          type: 'country',
          continentId: selectedContinent,
          countryId: selectedCountry,
          displayName: country.name[language] || country.name.en,
          location: {
            type: 'country',
            country: country.name.en,
            continent: continent.name.en,
          }
        };
      }
    } else if (selectedContinent) {
      const continent = getCurrentContinent();
      
      if (continent) {
        newDestination = {
          type: 'continent',
          continentId: selectedContinent,
          displayName: continent.name[language] || continent.name.en,
          location: {
            type: 'continent',
            continent: continent.name.en,
          }
        };
      }
    }

    if (newDestination) {
      // Check if this destination is already added
      const isDuplicate = addedDestinations.some(dest => 
        dest.type === newDestination!.type &&
        dest.continentId === newDestination!.continentId &&
        dest.countryId === newDestination!.countryId &&
        dest.cityId === newDestination!.cityId
      );

      if (!isDuplicate) {
        const updatedDestinations = [...addedDestinations, newDestination];
        setAddedDestinations(updatedDestinations);
        
        // Update the destinations for the parent component
        const destinationStrings = updatedDestinations.map(dest => {
          if (dest.type === 'city') return `${dest.cityId}, ${dest.countryId}`;
          if (dest.type === 'country') return dest.countryId || '';
          return dest.continentId || '';
        });
        
        // Pass the most specific location from the last added destination
        const lastLocation = updatedDestinations[updatedDestinations.length - 1].location;
        onDestinationChange(destinationStrings, lastLocation);
      }

      // Reset selections
      setSelectedContinent("");
      setSelectedCountry("");
      setSelectedCity("");
    }
  };

  const handleRemoveDestination = (index: number) => {
    const updatedDestinations = addedDestinations.filter((_, i) => i !== index);
    setAddedDestinations(updatedDestinations);
    
    const destinationStrings = updatedDestinations.map(dest => {
      if (dest.type === 'city') return `${dest.cityId}, ${dest.countryId}`;
      if (dest.type === 'country') return dest.countryId || '';
      return dest.continentId || '';
    });
    
    const lastLocation = updatedDestinations.length > 0 
      ? updatedDestinations[updatedDestinations.length - 1].location 
      : undefined;
    onDestinationChange(destinationStrings, lastLocation);
  };

  const handleContinentChange = (continentId: string) => {
    setSelectedContinent(continentId);
    setSelectedCountry("");
    setSelectedCity("");
  };

  const handleCountryChange = (countryId: string) => {
    setSelectedCountry(countryId);
    setSelectedCity("");
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Select value={selectedContinent} onValueChange={handleContinentChange}>
          <SelectTrigger>
            <SelectValue placeholder={
              language === 'ru' ? "Континент" :
              language === 'es' ? "Continente" : language === 'de' ? 'Kontinent' : "Continent"
            } />
          </SelectTrigger>
          <SelectContent>
            {destinations.map((continent) => (
              <SelectItem key={continent.id} value={continent.id}>
                {continent.name[language] || continent.name.en}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select 
          value={selectedCountry} 
          onValueChange={handleCountryChange}
          disabled={!selectedContinent}
        >
          <SelectTrigger>
            <SelectValue placeholder={
              language === 'ru' ? "Страна" :
              language === 'es' ? "País" : language === 'de' ? 'Land' : "Country"
            } />
          </SelectTrigger>
          <SelectContent>
            {getCurrentContinent()?.countries.map((country) => (
              <SelectItem key={country.id} value={country.id}>
                {country.name[language] || country.name.en}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select 
          value={selectedCity} 
          onValueChange={setSelectedCity}
          disabled={!selectedCountry}
        >
          <SelectTrigger>
            <SelectValue placeholder={
              language === 'ru' ? "Город" :
              language === 'es' ? "Ciudad" : language === 'de' ? 'Stadt' : "City"
            } />
          </SelectTrigger>
          <SelectContent>
            {getCurrentCountry()?.cities.map((city) => (
              <SelectItem key={city.id} value={city.id}>
                {city.name[language] || city.name.en}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button 
          onClick={handleAddDestination}
          disabled={!selectedContinent}
          className="bg-[#FF7F51] hover:bg-[#FF7F51]/90"
        >
          {language === 'ru' ? "Добавить" :
           language === 'es' ? "Añadir" : language === 'de' ? 'Hinzufügen' : "Add"}
        </Button>
      </div>

      {addedDestinations.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {addedDestinations.map((destination, index) => (
            <Badge 
              key={index} 
              variant="secondary" 
              className="flex items-center gap-1 px-3 py-1"
            >
              {destination.displayName}
              <X 
                className="h-3 w-3 cursor-pointer hover:text-red-500" 
                onClick={() => handleRemoveDestination(index)}
              />
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};
