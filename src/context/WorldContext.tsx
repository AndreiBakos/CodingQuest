import React, { createContext, useContext, useState } from 'react';

type WorldContextType = {
  selectedWorldId: string | null;
  setSelectedWorldId: (id: string | null) => void;
};

const WorldContext = createContext<WorldContextType | undefined>(undefined);

export const WorldProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedWorldId, setSelectedWorldId] = useState<string | null>(null);

  return (
    <WorldContext.Provider value={{ selectedWorldId, setSelectedWorldId }}>
      {children}
    </WorldContext.Provider>
  );
};

export const useWorldContext = () => {
  const context = useContext(WorldContext);
  if (!context) {
    throw new Error('useWorldContext must be used within a WorldProvider');
  }
  return context;
};
