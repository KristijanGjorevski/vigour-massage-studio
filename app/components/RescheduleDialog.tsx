/**
 * The dashboard's "Презакажи" dialog: a calendar (today to 60 days ahead, closed days greyed out), the free
 * times on the chosen day from /app/reschedule-slots (bookings + Google Calendar, the booking's own time
 * counts as free), and the e-mail to the client. The parent submits the move with `onConfirm`.
 */
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { SlotsResult } from "../services/reschedule.server";

export type Moving = {
  id: string;
  name: string;
  email: string;
  /** "чет, 10 дек 2026 во 15:00" */
  when: string;
  /** Current date and time in studio time: "2026-12-10", "15:00" */
  date: string;
  time: string;
  minutes: number;
};

export type RescheduleChoice = { date: string; time: string; notify: boolean; reason: string };

export const RESCHEDULE_MODAL_ID = "reschedule-modal";

export function RescheduleDialog({
  moving,
  window: range,
  mailReady,
  onConfirm,
}: {
  moving: Moving | null;
  window: { from: string; to: string; closedDays: string };
  mailReady: boolean;
  onConfirm: (choice: RescheduleChoice) => void;
}) {
  const slots = useFetcher<SlotsResult>();
  const picker = useRef<HTMLElementTagNameMap["s-date-picker"]>(null);
  const form = useRef<HTMLFormElement>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  // A new booking in the dialog starts fresh
  useEffect(() => {
    setDate("");
    setTime("");
  }, [moving?.id]);

  // React 18 does not pass a web component's own "change" event to onChange: listen on the element
  useEffect(() => {
    const el = picker.current;
    if (!el || !moving) return;
    const onChange = () => {
      const value = el.value || "";
      setDate(value);
      setTime("");
      if (value) slots.load(`/app/reschedule-slots?appointmentId=${encodeURIComponent(moving.id)}&date=${value}`);
    };
    el.addEventListener("change", onChange);
    return () => el.removeEventListener("change", onChange);
    // slots.load is stable for a fetcher
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving?.id]);

  const loading = slots.state === "loading";
  const result = date && !loading ? slots.data : undefined;

  const confirm = () => {
    if (!date || !time) return;
    const fields = form.current ? new FormData(form.current) : null;
    onConfirm({ date, time, notify: fields?.get("notify") === "1", reason: String(fields?.get("reason") || "") });
  };

  return (
    <s-modal id={RESCHEDULE_MODAL_ID} heading="Презакажи го терминот" size="large">
      <form ref={form} key={moving?.id ?? "none"} onSubmit={(e) => e.preventDefault()}>
        <s-stack gap="base">
          <s-paragraph>
            {moving &&
              `${moving.name}, сега ${moving.when} (${moving.minutes} мин). Изберете нов датум и слободен час: ` +
                "се нудат само часовите што се слободни и во апликацијата и во Google Calendar."}
          </s-paragraph>
          <s-date-picker
            ref={picker}
            key={moving?.id ?? "none"}
            type="single"
            allow={`${range.from}--${range.to}`}
            disallowDays={range.closedDays}
            defaultView={(moving?.date && moving.date >= range.from ? moving.date : range.from).slice(0, 7)}
          ></s-date-picker>

          {!date && <s-text color="subdued">Изберете датум.</s-text>}
          {date && loading && <s-spinner accessibilityLabel="Се вчитуваат слободните часови"></s-spinner>}
          {result && !result.ok && <s-banner tone="critical">{result.error}</s-banner>}
          {result?.ok && result.slots.length === 0 && (
            <s-banner tone="warning">Нема слободни часови на овој датум. Изберете друг.</s-banner>
          )}
          {result?.ok && result.slots.length > 0 && (
            <s-stack gap="small-200">
              <s-text type="strong">Слободни часови</s-text>
              <s-stack direction="inline" gap="small-200">
                {result.slots.map((slot) => {
                  const current = moving?.date === date && moving?.time === slot;
                  return (
                    <s-button
                      key={slot}
                      variant={slot === time ? "primary" : "secondary"}
                      disabled={current}
                      accessibilityLabel={current ? `${slot}, сегашниот термин` : slot}
                      onClick={() => setTime(slot)}
                    >
                      {current ? `${slot} (сега)` : slot}
                    </s-button>
                  );
                })}
              </s-stack>
            </s-stack>
          )}

          {mailReady ? (
            <>
              <s-checkbox
                name="notify"
                value="1"
                defaultChecked
                label="Испрати е-пошта до клиентот со новиот термин"
                details={moving?.email}
              ></s-checkbox>
              <s-text-area name="reason" label="Порака (по избор, ја гледа клиентот)" rows={2} maxLength={500}></s-text-area>
            </>
          ) : (
            <s-paragraph color="subdued">
              Е-пошта до клиентите не е поставена, па клиентот нема да биде известен автоматски.
            </s-paragraph>
          )}
        </s-stack>
      </form>
      <s-button
        slot="primary-action"
        variant="primary"
        disabled={!date || !time}
        commandFor={RESCHEDULE_MODAL_ID}
        command="--hide"
        onClick={confirm}
      >
        {date && time ? `Презакажи за ${date.split("-").reverse().join(".")} во ${time}` : "Презакажи"}
      </s-button>
      <s-button slot="secondary-actions" commandFor={RESCHEDULE_MODAL_ID} command="--hide">
        Назад
      </s-button>
    </s-modal>
  );
}
