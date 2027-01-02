# Rain on glass in 0.28.3

The reference is *Rain against the window* by cori, PDSounds number
600, public domain, hosted by Wikimedia Commons. I used seconds 40–48
of the mono recording. An earlier section, seconds 5–13, has strong
wind noise. Copying those large changes in level would bring back the
pulsing that listeners noticed.

## What the control does

**Through glass** softens the fine spray outside. Each impact also
excites two short resonances in the glass and a lower one in the frame.
The frame carries some of the low outdoor wash. Moving the slider
changes how these sounds mix without rescheduling any drops.

At a Window starts at 76%. Other outdoor presets start at zero, as do
older saved settings that lack the new value. In a Tent still has its
own three controls. Fan & Rain and Night Train use At a Window.

## At a Window

| Measure | 0.28.2 | Recording | 0.28.3 |
| --- | ---: | ---: | ---: |
| Local contrast at 1,180 Hz | 0.01 dB | 2.95 dB | 3.09 dB |
| Local contrast at 1,670 Hz | 0.25 dB | 2.61 dB | 2.57 dB |
| 4–8 kHz relative to 400–1,800 Hz | −7.61 dB | −17.30 dB | −8.49 dB |
| 50 ms level spread | 1.77 dB | 6.84 dB | 2.39 dB |
| One-second level spread | 0.28 dB | 3.67 dB | 0.31 dB |

I kept more of the fine rain audible than in the recording so the
window still sounds distinct from On a Roof. The strongest gusts and
close impacts are gentler here. These measures describe one window
and microphone position. The reference gives no stereo information.

In a separate check, eight fresh renders with seeds 1–8 averaged
2.96 and 2.62 dB at the two resonances, up from 0.13 and 0.06 dB.
Seconds 56–64 of the recording measured 1.98 and 1.69 dB. The new
sound emphasises the pane more than this second passage.

## Method

The table uses seconds 1–9 of both renders before mixing, at 48 kHz in
128-frame blocks. The random source starts at 85412 and uses multiplier
1664525 and increment 1013904223 modulo 2³². The spectra are the mean
of the channels’ Welch estimates with 8,192-sample Hann windows and
50% overlap. Local contrast compares power in a 50 Hz band with the
mean of two equal bands centred 100 Hz either side. Level spread is
the difference between the 95th and 5th percentiles of RMS levels in
dB across consecutive windows. These figures use unfiltered samples.

I switched one running generator through all 1,024 combinations of
the ten outdoor sliders at their extremes, holding each for at least
200 ms at 32, 44.1, 48 and 96 kHz. The highest absolute sample was
below 0.359. A separate test returns the slider to zero and compares
the resulting samples to an untouched generator after the tails decay.
