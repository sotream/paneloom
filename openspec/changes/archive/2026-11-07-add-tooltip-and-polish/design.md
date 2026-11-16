## Decisions

- **Flat threshold.** A change is flat when `|current - previous| / |previous|` is below 0.5 %. It shows the right arrow and the signed number (for example "+0.3%"), result `neutral`. This replaces "rounds to 0.0 %" and is a value the designer must approve.
- **Zero previous.** `previous` of 0 gives the absolute change `current - 0` with a sign and the unit, direction and colour as usual. A missing `previous` stays "No comparison". Delta gets an optional `unit` used only for this text.
- **Tooltip behaviour.** Opens above the trigger after 500 ms of hover, at once on keyboard focus, closes on leave, blur and Esc. It is described by `aria-describedby` from the trigger, has `role="tooltip"`, does not take focus and is not rendered when the text is empty.
- **Unit and `max`.** `ThresholdMeter` takes `unit` (default `%`). With `%`, `max` defaults to 100; with any other unit `max` is required by the type. The limit text defaults to `limit <limit><unit>`.
- **Footer literals.** Nothing is changed in the shimmer: it is `transparent`, `surface-skeleton-strong`, `transparent` already. The drift test gets a check that no component stylesheet contains a colour literal (`#...`, `rgb(`, `rgba(`, `hsl(`).

## Open questions

- Flat threshold value (0.5 %) for the designer.
- Tooltip delays and placement when there is no room above.
