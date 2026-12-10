import { format } from "date-fns";
import { CalendarDays } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const rangeCalendarClassNames = {
  root: "p-3 text-white",
  months: "flex",
  month: "space-y-3",
  month_caption: "flex h-8 items-center justify-center",
  caption_label: "text-sm font-medium",
  nav: "absolute inset-x-3 top-3 flex items-center justify-between",
  button_previous:
    "inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:bg-slate-800",
  button_next:
    "inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:bg-slate-800",
  month_grid: "w-full border-collapse",
  weekdays: "flex",
  weekday: "w-9 text-center text-[0.8rem] font-normal text-slate-400",
  week: "mt-2 flex w-full",
  day: "h-9 w-9 p-0 text-center text-sm",
  day_button: "h-9 w-9 rounded-md font-normal hover:bg-slate-800",
  selected: "bg-cyan-600 text-white",
  range_middle: "!bg-cyan-900/60 !text-white",
  today: "font-semibold text-cyan-300",
  outside: "text-slate-600",
  hidden: "invisible",
};

const triggerClass =
  "flex h-10 w-full items-center justify-between rounded-md border border-slate-600 bg-slate-950/60 px-3 text-left text-sm text-white outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";

export function localDateKey(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function dateRangeKeys(range: DateRange | undefined) {
  return {
    from: range?.from ? format(range.from, "yyyy-MM-dd") : "",
    to: range?.to ? format(range.to, "yyyy-MM-dd") : "",
  };
}

type Props = {
  value: DateRange | undefined;
  onChange: (range: DateRange | undefined) => void;
};

export function InventoryDateRangePicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerClass}>
          <span className={value?.from ? "text-white" : "text-slate-500"}>
            {value?.from
              ? `${format(value.from, "dd MMM yyyy")} - ${value.to ? format(value.to, "dd MMM yyyy") : "select end"}`
              : "All dates"}
          </span>
          <CalendarDays className="h-4 w-4 text-slate-400" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto border-slate-700 bg-slate-900 p-0 text-white">
        <Calendar
          mode="range"
          selected={value}
          onSelect={onChange}
          numberOfMonths={1}
          defaultMonth={value?.from}
          classNames={rangeCalendarClassNames}
        />
        <div className="flex justify-between border-t border-slate-700 px-3 py-2">
          <button type="button" onClick={() => onChange(undefined)} className="text-sm text-slate-400 hover:text-white">
            Clear
          </button>
          <button type="button" onClick={() => setOpen(false)} className="text-sm font-medium text-cyan-300 hover:text-cyan-200">
            Done
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
