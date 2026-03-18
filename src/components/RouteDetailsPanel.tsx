import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";

interface PlaceInfo {
  lat: number;
  lng: number;
  title: string;
  address: string;
  multilingual?: any;
}

interface RouteInfo {
  distance: string;
  duration: string;
}

interface RouteDetailsPanelProps {
  days: number[];
  selectedDay: number;
  onSelectDay: (day: number) => void;
  places: PlaceInfo[];
  routeInfo: RouteInfo[];
  isLoading: boolean;
}

const RouteDetailsPanel = ({
  days,
  selectedDay,
  onSelectDay,
  places,
  routeInfo,
  isLoading,
}: RouteDetailsPanelProps) => {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col h-full">
      <div className="flex gap-2 px-4 py-3 overflow-x-auto no-scrollbar border-b">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-[100px] flex-shrink-0" />
          ))
        ) : (
          days.map((day) => (
            <button
              key={day}
              onClick={() => onSelectDay(day)}
              className={`h-10 px-5 flex-shrink-0 text-sm font-medium rounded-md transition-colors ${
                selectedDay === day
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "border border-border hover:bg-muted"
              }`}
            >
              {String(day).padStart(2, '0')} {t('day')}
            </button>
          ))
        )}
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index}>
              <Card className="p-4">
                <Skeleton className="h-4 w-3/4 mb-2" />
              </Card>
              <div className="py-2 px-4">
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))
        ) : (
          places.map((place, index) => (
            <div key={index}>
              <Card className="p-4 space-y-1">
                <div className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center mt-0.5">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-medium text-foreground">{place.title}</h3>
                    <p className="text-sm text-muted-foreground">{place.address}</p>
                  </div>
                </div>
              </Card>
              {index < routeInfo.length && (routeInfo[index].distance || routeInfo[index].duration) && (
                <div className="py-2 px-4 flex items-center ml-3">
                  <div className="w-0.5 h-10 bg-primary/20 rounded-full relative mr-3">
                    <div className="absolute top-0 left-0 w-full bg-primary rounded-full h-[70%]" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {[routeInfo[index].distance, routeInfo[index].duration].filter(Boolean).join(' • ')}
                  </p>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default RouteDetailsPanel;
