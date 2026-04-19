import React, { createContext, useCallback, useContext, useState } from "react";

interface PlaceDetailContextValue {
  openPlaceId: string | null;
  openPlace: (placeId: string) => void;
  closePlace: () => void;
}

const PlaceDetailContext = createContext<PlaceDetailContextValue | undefined>(undefined);

export const PlaceDetailProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [openPlaceId, setOpenPlaceId] = useState<string | null>(null);

  const openPlace = useCallback((placeId: string) => {
    if (!placeId) return;
    setOpenPlaceId(placeId);
  }, []);

  const closePlace = useCallback(() => {
    setOpenPlaceId(null);
  }, []);

  return (
    <PlaceDetailContext.Provider value={{ openPlaceId, openPlace, closePlace }}>
      {children}
    </PlaceDetailContext.Provider>
  );
};

export const usePlaceDetail = () => {
  const ctx = useContext(PlaceDetailContext);
  if (!ctx) throw new Error("usePlaceDetail must be used within a PlaceDetailProvider");
  return ctx;
};
