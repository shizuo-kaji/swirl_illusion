# Swirl Illusion

**Live demo: https://shizuo-kaji.github.io/swirl_illusion/**

This is a web implementation of an illusion from T. Tokieda's presentation.
Note that the digital version is simplified compared to the more sophisticated original physical installation.

## How it works

The fan is translated along a Lissajous figure — a closed parametric curve produced by two
sinusoidal oscillations, one per axis:

```
x(t) = Width · Radius · cos(Ratio · t · Speed · π)
y(t) =         Radius · sin(         t · Speed · π)
```

When Width = 1 and Ratio = 1 this is a circle. Changing Ratio to 2 produces a figure-8;
other ratios produce various knots. Changing Width stretches the x-axis into an ellipse.

## The illusion

The fan images have N-fold rotational symmetry (N = 12 or 24 blades). A fan rotated by
any multiple of 360°/N looks identical. Because of this, the visual system cannot tell
a small translation apart from a small rotation — it picks whichever explanation requires
less apparent motion.

This is the same mechanism as the wagon-wheel effect seen in film, where wheels appear to spin backwards. Leon Glass's [Glass patterns](http://www.scholarpedia.org/article/Glass_patterns) may also be related.

## Controls

| Control | Effect |
|---------|--------|
| Speed | Oscillation rate. Small changes can flip the perceived rotation direction. |
| Radius | Size of the orbit — how far the fan travels from center. |
| Width | Stretches the x-axis; turns a circle into an ellipse or figure-8. |
| Ratio | Frequency ratio between x and y axes; changes the Lissajous knot shape. |
| Image button | Cycles through the four fan images. |

## Running

Open `index.html` directly in a browser — no server or dependencies required.
The fan images are drawn at runtime with the Canvas API.
