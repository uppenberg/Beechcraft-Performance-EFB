# Central Dispatch presets

Local presets can be created or edited in Dispatch. For each arrival, choose an
ETA or a trip time in the preset editor. Destination trip time starts at ETD;
alternate trip times start at Destination ETA. Search for a local preset and use
the pen in its search result to edit it without loading it into Dispatch.

Edit `dispatch-presets.json` to distribute read-only presets with the app.
Each item has an uppercase name, `departure`, `destination`, `alternate1`, and
optional `alternate2` ICAO codes. Optional `etd`, `etaDestination`,
`etaAlternate1`, and `etaAlternate2` are UTC times in `HH:MM` format.
The optional `destinationTriptime`, `alternate1Triptime` and `alternate2Triptime`
fields are durations in `HH:MM` format (for example `00:35` is 35 minutes).
If the corresponding ETA is omitted, Destination ETA is calculated from ETD plus
`destinationTriptime`; each alternate ETA is calculated from Destination ETA plus
its own trip time. Omitted trip times default to one hour. An explicit ETA takes
precedence over its trip time when the preset loads. Changing ETD shifts preset
ETAs by the same amount, retaining their original intervals; an ETA edited by the
crew remains fixed. These calculations
carry arrival dates across UTC midnight. Dispatch shows an editable UTC date on
each location card. Loading a preset uses the selected departure date; preset
clock times are interpreted as the next occurrence at or after their parent
leg (destination after departure, each alternate after destination). Presets
remain reusable and do not save calendar dates. Review the displayed dates
after loading, especially if a manually planned arrival is more than a day away.

Editing an arrival date or time makes that arrival manual: subsequent departure
changes preserve its complete date/time. Automatic arrivals continue to follow
their parent leg and trip time. Forecast wind and the alternate advisory use
the same explicit arrival timestamp. Dates are saved with Dispatch drafts and
are not silently advanced when the draft is reopened. Older drafts without
dates require review and confirmation of suggested dates before calculation.

Do not include weather, masses,
runway conditions, results, or verification status.

Example item:

```json
{
  "name": "EXAMPLE",
  "departure": "ESSA",
  "destination": "ESGG",
  "alternate1": "ESMS",
  "alternate2": "",
  "etd": "09:00",
  "destinationTriptime": "00:35",
  "alternate1Triptime": "00:25",
  "alternate2Triptime": "01:30",
  "etaAlternate2": "11:15"
}
```

This example defaults Destination to 09:35 and Alternate 1 to 10:00. Alternate 2
uses the explicitly set ETA of 11:15 instead of the calculated 11:05.

The file is installed for offline use and updated with the app release. The
airports must be available in the active airport data when a preset is loaded.
Local presets are stored separately and cannot overwrite a central preset.
