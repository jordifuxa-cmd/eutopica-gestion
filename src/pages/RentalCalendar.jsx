import React, { useState, useEffect, useMemo } from 'react';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import format from 'date-fns/format';
import parse from 'date-fns/parse';
import startOfWeek from 'date-fns/startOfWeek';
import getDay from 'date-fns/getDay';
import es from 'date-fns/locale/es';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { ChevronLeft, ChevronRight, LayoutGrid, Calendar as CalendarIcon, List } from 'lucide-react';
import { isSameDay, startOfDay } from 'date-fns';

const locales = {
    'es': es,
};

const localizer = dateFnsLocalizer({
    format,
    parse,
    startOfWeek,
    getDay,
    locales,
});

const getEventColorObj = (status) => {
    switch (status) {
        case 'completed': return { bg: 'bg-gray-100', border: 'border-gray-500', text: 'text-gray-800', dot: 'bg-gray-500', hexBg: '#616161', hexText: '#ffffff' };
        case 'active': return { bg: 'bg-blue-50', border: 'border-blue-500', text: 'text-blue-800', dot: 'bg-blue-500', hexBg: '#039be5', hexText: '#ffffff' };
        case 'pending': return { bg: 'bg-amber-50', border: 'border-amber-500', text: 'text-amber-800', dot: 'bg-amber-500', hexBg: '#f6bf26', hexText: '#3c4043' };
        case 'review': return { bg: 'bg-purple-50', border: 'border-purple-500', text: 'text-purple-800', dot: 'bg-purple-500', hexBg: '#8e24aa', hexText: '#ffffff' };
        default: return { bg: 'bg-blue-50', border: 'border-blue-500', text: 'text-blue-800', dot: 'bg-blue-500', hexBg: '#039be5', hexText: '#ffffff' };
    }
};

const CustomWeekHeader = ({ date, label }) => {
    const today = new Date();
    const isToday = date.getDate() === today.getDate() && date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
    const dayName = format(date, 'EEE', { locale: es }).toUpperCase().replace('.', '');
    const dayNumber = format(date, 'd');

    return (
        <div className="flex flex-col items-center justify-center py-2 h-full">
            <span className={`text-[11px] font-semibold tracking-wide mb-1 ${isToday ? 'text-blue-600' : 'text-gray-500'}`}>
                {dayName}
            </span>
            <span
                className={`flex items-center justify-center w-8 h-8 text-xl font-normal ${isToday ? 'bg-blue-600 text-white rounded-full' : 'text-gray-800'}`}
                style={isToday ? { backgroundColor: '#1a73e8' } : {}}
            >
                {dayNumber}
            </span>
        </div>
    );
};

const RentalEvent = ({ event }) => {
    const status = event.resource.status;
    const colors = getEventColorObj(status);

    return (
        <div
            className="flex flex-col w-full overflow-hidden leading-tight px-2 py-0.5 mb-[1px] cursor-pointer hover:opacity-90 transition-opacity shadow-sm"
            style={{
                backgroundColor: colors.hexBg,
                color: colors.hexText,
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 500
            }}
        >
            <div className="truncate font-medium">{event.title}</div>
            {event.client && (
                <div className="truncate opacity-90 text-[10px]" style={{ lineHeight: '1.2' }}>{event.client}</div>
            )}
        </div>
    );
};

// Tarjeta Estilo Google para lista inferior de Mes y vista de Agenda
const GoogleStyleEventCard = ({ event, onClick }) => {
    const colors = getEventColorObj(event.resource.status);
    return (
        <div 
            onClick={() => onClick(event)}
            className={`flex flex-col w-full px-2.5 py-1.5 mb-1.5 rounded-lg border-l-[3px] shadow-sm cursor-pointer active:scale-[0.98] transition-transform ${colors.bg} ${colors.border}`}
        >
            <div className={`font-bold text-[13px] ${colors.text} leading-snug break-words line-clamp-2`}>
                {event.title}
            </div>
            <div className="flex flex-col mt-0.5">
                <div className="text-[11px] font-medium text-gray-500">
                    {format(event.start, 'HH:mm')} - {format(event.end, 'HH:mm')}
                </div>
                {event.client && (
                    <div className="text-[11px] text-gray-400 mt-[2px] truncate max-w-full">
                        {event.client}
                    </div>
                )}
            </div>
        </div>
    );
};

const RentalCalendar = ({ rentals, onEventClick, onSlotSelect }) => {
    const [events, setEvents] = useState([]);
    const [date, setDate] = useState(new Date());
    const [view, setView] = useState('month');
    const [filters, setFilters] = useState({
        pending: true,
        active: false,
        review: false,
        completed: false
    });
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
    const [selectedMobileDate, setSelectedMobileDate] = useState(startOfDay(new Date()));

    useEffect(() => {
        if (rentals) {
            const formattedEvents = rentals
                .filter(rental => filters[rental.status])
                .map(rental => {
                    const start = rental.startDate?.toDate ? rental.startDate.toDate() : new Date(rental.startDate);
                    const end = rental.endDate?.toDate ? rental.endDate.toDate() : new Date(rental.endDate);
                    const isSameDay = start.getDate() === end.getDate() &&
                        start.getMonth() === end.getMonth() &&
                        start.getFullYear() === end.getFullYear();

                    const allDay = !isSameDay;

                    return {
                        title: rental.eventName,
                        client: rental.clientName,
                        start: start,
                        end: end,
                        allDay: allDay,
                        resource: rental,
                    };
                });
            setEvents(formattedEvents);
        }
    }, [rentals, filters]);

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', handleResize);
        if (window.innerWidth < 768) setView('agenda');
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const handleFilterChange = (status) => {
        setFilters(prev => ({
            ...prev,
            [status]: !prev[status]
        }));
    };

    const handleNavigate = (newDate) => setDate(newDate);
    const handleView = (newView) => setView(newView);

    const handleSelectEvent = (event) => {
        if (onEventClick) {
            onEventClick(event.resource);
        }
    };

    const handleSelectSlot = (slotInfo) => {
        if (isMobile && view === 'month') {
            setSelectedMobileDate(startOfDay(slotInfo.start));
        }
        if (onSlotSelect) {
            onSlotSelect(slotInfo);
        }
    };

    // Filtros Chips (Mobile First)
    const CustomToolbar = ({ onNavigate, onView, date, view, filters, onFilterChange, isMobile }) => {
        const goToBack = () => onNavigate('PREV');
        const goToNext = () => onNavigate('NEXT');
        const goToCurrent = () => onNavigate('TODAY');

        const formattedLabel = () => (
            <span className={`capitalize font-bold text-gray-800 tracking-tight ${isMobile ? 'text-lg' : 'text-2xl'}`}>
                {format(date, isMobile ? 'MMM yyyy' : 'MMMM yyyy', { locale: es })}
            </span>
        );

        return (
            <div className={`flex flex-col gap-4 mb-4 ${!isMobile ? 'lg:flex-row lg:justify-between lg:items-center' : ''}`}>
                {/* Header & Nav */}
                <div className={`flex items-center ${isMobile ? 'justify-between w-full' : 'gap-4 order-1'}`}>
                    {formattedLabel()}
                    <div className="flex items-center bg-gray-100 rounded-full p-1 ml-4 justify-between w-[80px] md:w-auto">
                        <button onClick={goToBack} className="p-1.5 rounded-full hover:bg-white text-gray-600 transition-all shadow-sm">
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        {!isMobile && (
                            <button onClick={goToCurrent} className="px-3 text-xs font-bold text-gray-600 hover:text-blue-600">
                                HOY
                            </button>
                        )}
                        <button onClick={goToNext} className="p-1.5 rounded-full hover:bg-white text-gray-600 transition-all shadow-sm">
                            <ChevronRight className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Filters (Chips - Horizontal Scrollable) */}
                <div className={`flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar order-3 lg:order-2 ${isMobile ? 'w-[calc(100vw-2rem)] -mx-4 px-4' : ''}`}>
                    {filters && [
                        { id: 'pending', label: 'Pendientes', colors: 'text-amber-700 bg-amber-50 border-amber-200', active: 'bg-amber-500 text-white border-amber-500' },
                        { id: 'active', label: 'Enviados', colors: 'text-blue-700 bg-blue-50 border-blue-200', active: 'bg-blue-600 text-white border-blue-600' },
                        { id: 'review', label: 'Revisión', colors: 'text-purple-700 bg-purple-50 border-purple-200', active: 'bg-purple-600 text-white border-purple-600' },
                        { id: 'completed', label: 'Finalizados', colors: 'text-gray-700 bg-gray-100 border-gray-300', active: 'bg-gray-600 text-white border-gray-600' }
                    ].map(f => (
                        <button
                            key={f.id}
                            onClick={() => onFilterChange(f.id)}
                            className={`whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${filters[f.id] ? f.active + ' shadow-sm' : f.colors}`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>

                {/* View Switcher */}
                <div className={`flex bg-gray-100 rounded-lg p-1 ${isMobile ? 'w-full order-2' : 'order-2 lg:order-3'}`}>
                    <button
                        onClick={() => onView('month')}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all flex-1 justify-center ${view === 'month' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                    >
                        <LayoutGrid className="w-4 h-4" /> {isMobile ? 'Mes' : 'Mes'}
                    </button>
                    {!isMobile && (
                        <button
                            onClick={() => onView('week')}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${view === 'week' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                        >
                            <CalendarIcon className="w-4 h-4" /> Semana
                        </button>
                    )}
                    <button
                        onClick={() => onView('agenda')}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all flex-1 justify-center ${view === 'agenda' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                    >
                        <List className="w-4 h-4" /> {isMobile ? 'Agenda' : 'Agenda'}
                    </button>
                </div>
            </div>
        );
    };

    // Custom Date Header (For Desktop & Mobile Dots)
    const CustomDateHeader = ({ date, label, isOffRange }) => {
        const today = new Date();
        const isToday = isSameDay(date, today);
        const isSelected = isMobile && selectedMobileDate && isSameDay(date, selectedMobileDate);
        
        // Find events for this day
        const dayEvents = events.filter(e => isSameDay(e.start, date) || isSameDay(e.end, date) || (e.start <= date && e.end >= date));

        return (
            <div 
                className="flex flex-col items-center pt-1 pb-1 w-full h-full cursor-pointer"
                onClick={(e) => {
                    e.stopPropagation();
                    if (isMobile) {
                        setSelectedMobileDate(startOfDay(date));
                    }
                }}
            >
                <span
                    className={`
                        flex items-center justify-center w-8 h-8 text-sm font-medium rounded-full mb-1 transition-colors
                        ${isToday ? 'bg-blue-600 text-white shadow-sm font-bold' : isSelected ? 'bg-blue-100 text-blue-700 font-bold' : 'text-gray-700'}
                        ${isOffRange && !isToday && !isSelected ? 'opacity-30' : ''}
                    `}
                >
                    {label}
                </span>
                
                {/* Dots container for Mobile Month View */}
                {isMobile && dayEvents.length > 0 && (
                    <div className="flex gap-0.5 mt-0.5 justify-center flex-wrap max-w-[24px]">
                        {dayEvents.slice(0, 4).map((e, index) => {
                            const colors = getEventColorObj(e.resource.status);
                            return <div key={index} className={`w-1.5 h-1.5 rounded-full ${colors.dot}`} />
                        })}
                    </div>
                )}
            </div>
        );
    };

    const components = {
        toolbar: (props) => (
            <CustomToolbar {...props} filters={filters} onFilterChange={handleFilterChange} isMobile={isMobile} />
        ),
        month: {
            event: isMobile ? () => null : RentalEvent, // Hide text events in mobile month view
            dateHeader: CustomDateHeader
        },
        week: {
            event: RentalEvent,
            header: CustomWeekHeader
        }
    };

    // Agrupación de Agenda infinita (Solo futuros y hoy)
    const groupedAgendaEvents = useMemo(() => {
        if (!isMobile || view !== 'agenda') return [];
        const today = startOfDay(new Date());
        
        let validEvents = events.filter(e => e.start >= today || e.end >= today);
        // Sort chronologically
        validEvents.sort((a, b) => a.start.getTime() - b.start.getTime());

        const groups = {};
        validEvents.forEach(evt => {
            const dateKey = format(evt.start, 'yyyy-MM-dd');
            if (!groups[dateKey]) groups[dateKey] = [];
            groups[dateKey].push(evt);
        });

        // Convert object to array sorted by date
        return Object.keys(groups).sort().map(key => ({
            date: parse(key, 'yyyy-MM-dd', new Date()),
            events: groups[key]
        }));
    }, [events, isMobile, view]);

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-50 dark:border-gray-800 p-4 min-h-[calc(100vh-120px)] flex flex-col">
            
            {/* If Mobile + Agenda View -> Show completely custom agenda list */}
            {isMobile && view === 'agenda' ? (
                <div className="flex flex-col h-full overflow-hidden">
                    <CustomToolbar date={date} view={view} onNavigate={handleNavigate} onView={handleView} filters={filters} onFilterChange={handleFilterChange} isMobile={isMobile} />
                    
                    <div className="flex-1 overflow-y-auto pt-2 space-y-6">
                        {groupedAgendaEvents.length === 0 ? (
                            <div className="text-center py-20 text-gray-400">
                                <CalendarIcon className="w-12 h-12 mx-auto mb-3 opacity-20" />
                                <p>No hay eventos futuros programados.</p>
                            </div>
                        ) : (
                            groupedAgendaEvents.map(group => (
                                <div key={group.date.toString()} className="flex gap-2">
                                    <div className="w-10 shrink-0 flex flex-col items-center pt-1.5">
                                        <span className="text-xl font-black text-gray-800 leading-none">
                                            {format(group.date, 'd')}
                                        </span>
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                                            {format(group.date, 'EEE', { locale: es }).replace('.', '')}
                                        </span>
                                    </div>
                                    <div className="flex-1 space-y-1">
                                        {group.events.map(evt => (
                                            <GoogleStyleEventCard key={evt.resource.id} event={evt} onClick={handleSelectEvent} />
                                        ))}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            ) : (
                <div className="flex flex-col flex-1 w-full">
                    <Calendar
                        localizer={localizer}
                        events={events}
                        startAccessor="start"
                        endAccessor="end"
                        style={{ height: isMobile && view === 'month' ? '320px' : '100%' }}
                        culture='es'
                        date={date}
                        view={view}
                        onNavigate={handleNavigate}
                        onView={handleView}
                        popup={true}
                        messages={{
                            next: "Sig",
                            previous: "Ant",
                            today: "Hoy",
                            month: "Mes",
                            week: "Sem",
                            day: "Día",
                            agenda: "Agenda",
                            date: "Fecha",
                            time: "Hora",
                            event: "Evento",
                            allDay: "",
                            noEventsInRange: "No hay eventos.",
                            showMore: total => `+${total} más`
                        }}
                        eventPropGetter={() => ({ style: { backgroundColor: 'transparent', border: 'none', padding: '0px', outline: 'none' }})}
                        dayPropGetter={() => ({ style: { backgroundColor: '#ffffff' }})}
                        onSelectEvent={handleSelectEvent}
                        onSelectSlot={handleSelectSlot}
                        selectable={true}
                        components={components}
                        className={`flex-none clean-calendar-styles ${isMobile ? 'mobile-calendar' : ''}`}
                    />

                    {/* Bottom List for Mobile Month View */}
                    {isMobile && view === 'month' && selectedMobileDate && (
                        <div className="flex-1 overflow-y-auto w-full mt-4 custom-bottom-list border-t border-gray-100 pt-3 px-1 pb-24 min-h-[150px]">
                            <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                                <CalendarIcon className="w-3 h-3" /> 
                                {format(selectedMobileDate, "EEEE, d 'de' MMMM", { locale: es })}
                            </h3>
                            <div className="space-y-1.5">
                                {events.filter(e => isSameDay(e.start, selectedMobileDate) || isSameDay(e.end, selectedMobileDate) || (e.start <= selectedMobileDate && e.end >= selectedMobileDate)).length > 0 ? (
                                    events.filter(e => isSameDay(e.start, selectedMobileDate) || isSameDay(e.end, selectedMobileDate) || (e.start <= selectedMobileDate && e.end >= selectedMobileDate)).map(evt => (
                                        <GoogleStyleEventCard key={evt.resource.id} event={evt} onClick={handleSelectEvent} />
                                    ))
                                ) : (
                                    <p className="text-gray-400 text-sm py-4 italic">No hay eventos para este día.</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}


            {/* STYLE OVERRIDES */}
            <style>{`
                /* Hide scrollbars for the chips */
                .hide-scrollbar::-webkit-scrollbar { display: none; }
                .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
                
                /* Clean Calendar Styles */
                .clean-calendar-styles, .rbc-calendar { background-color: transparent !important; font-family: 'Inter', system-ui, sans-serif; }
                .rbc-month-view { background-color: #ffffff; border: none !important; border-top: 1px solid #f1f3f4 !important; }
                
                /* Month Header (Days of week) */
                .rbc-header { background-color: #ffffff; padding: 10px 0 !important; font-weight: 600 !important; color: #70757a !important; font-size: 11px !important; text-transform: uppercase !important; border-bottom: none !important; border-left: none !important; text-align: center !important; }
                
                /* Cells */
                .rbc-day-bg { border-left: none !important; border-right: none !important; }
                .rbc-month-row { border-top: 1px solid #f1f3f4 !important; overflow: visible !important; min-height: ${isMobile ? '65px' : '100px'}; }
                .rbc-today { background-color: transparent !important; }
                .rbc-date-cell { padding: 0 !important; cursor: pointer; }
                
                /* Hide 'Show More' */
                .rbc-show-more { font-size: 11px !important; font-weight: bold !important; color: #3c4043 !important; text-align: center !important; }
                
                /* Hide Event wrapper completely */
                .rbc-event { background-color: transparent !important; border: none !important; padding: 0 !important; outline: none !important; box-shadow: none !important; }
            `}</style>
        </div>
    );
};

export default RentalCalendar;
