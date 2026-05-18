
import React, { createContext, useContext, useState } from 'react';

const DetailDrawerContext = createContext();

export const useDetailDrawer = () => {
    return useContext(DetailDrawerContext);
};

export const DetailDrawerProvider = ({ children }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [selectedVariant, setSelectedVariant] = useState(null);

    const openDrawer = (variant) => {
        setSelectedVariant(variant);
        setIsOpen(true);
    };

    const closeDrawer = () => {
        setIsOpen(false);
        setSelectedVariant(null);
    };

    const value = {
        isOpen,
        selectedVariant,
        openDrawer,
        closeDrawer
    };

    return (
        <DetailDrawerContext.Provider value={value}>
            {children}
        </DetailDrawerContext.Provider>
    );
};
