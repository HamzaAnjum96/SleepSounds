# Bedroom Fan

The [four household recordings](starlight-029-fan.md) have a broad
rush, a repeating pulse from the blades and little top-end hiss. The
motor sits behind the air in the new version and its upper harmonics
soften at high speed. Its pitch follows the power supply. The blades
keep their own rate and small differences in shape. Changing fan size
or airflow now moves the filter gradually.

| Measure | Four fans | 0.29.1 | Revised |
| --- | ---: | ---: | ---: |
| Median power frequency | 102–564 Hz | 346 Hz | 346 Hz |
| 90th percentile power frequency | 844–1,342 Hz | 1,192 Hz | 1,152 Hz |
| Power above 4 kHz | | 0.63% | 0.55% |
| Power in the 120 Hz motor line | | 3.43% | 2.33% |
| Loudest 20 ms | | −12.65 dBFS | −13.91 dBFS |

Both renders use Bedroom Fan for 96 seconds at 48 kHz, with seed 32
from the fan tests. Frequency shares use Welch spectra with half-second
Hann windows and half overlap. The 120 Hz line uses the sine and cosine
projections over each second, divided by the full signal power. Levels
use consecutive RMS windows before mixing. The left and right channels
are identical.
