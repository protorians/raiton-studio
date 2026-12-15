import {cn} from "../lib/utils.ts"

interface BrandLogoProps {
  /** Extra classes applied to the root SVG. */
  className?: string
  /** Hide the logo from assistive technology when a visible text label sits next to it. */
  decorative?: boolean
  /** Accessible name used when the logo is exposed. */
  title?: string
}

/**
 * The Protorians "Retro" mark, recoloured with the @raiton/studio orange palette.
 *
 * Colours come from the `--studio-logo-*` custom properties declared in `styles.css` so the
 * mark follows the Studio theme and can be tinted per surface without duplicating the paths.
 * Fills are flat on purpose: no gradients, highlights or glow.
 */
export function BrandLogo({className, decorative = false, title = "Raiton Studio"}: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1250.8 1091.79"
      className={cn("brand-logo block h-auto w-auto", className)}
      focusable="false"
      {...(decorative ? {role: "presentation", "aria-hidden": true} : {role: "img", "aria-label": title})}
    >
      <title>{title}</title>

      <path
        fill="var(--studio-logo-shell, #ff9a3d)"
        d="M650.76,1077.48L1246.49,90.53c11.92-19.75-2.3-44.94-25.37-44.94H29.67c-23.07,0-37.29,25.19-25.37,44.94l595.72,986.94c11.52,19.09,39.21,19.09,50.73,0Z"
      />
      <path
        fill="var(--studio-logo-core, #ff6a12)"
        d="M644.86,793.8L975.66,245.76c9.15-15.15-1.77-34.48-19.46-34.48H294.6c-17.7,0-28.61,19.33-19.46,34.48l330.8,548.04c8.84,14.65,30.08,14.65,38.92,0Z"
      />
      <polygon
        fill="var(--studio-logo-accent, #ff5200)"
        points="753.35 958.97 724.39 906.47 693.41 960.13 753.35 958.97"
      />
      <polygon
        fill="var(--studio-logo-accent, #ff5200)"
        points="373.14 748.55 342.16 697.23 313.3 752.05 373.14 748.55"
      />

      <g>
        <path
          fill="var(--studio-logo-accent, #ff5200)"
          d="M678.98,33.39c-132.32-94.05-329.16,40.46-329.16,40.46-2.94,2.73-8.2,8.2-8.2,8.2,0,0,.43.04,1.2.13,25.95-2.68,64.93.34,109.51,27.29,80.64,48.75,154.48,164.49,158.85,314.31,2.5,85.55-41,164.66-78.78,216.81,18.5-.83,7.7,80.64,7.7,80.64-97.71,120.88-111.54,209.96-111.54,209.96,19.68-84.2,239.49-246.05,239.49-246.05,0,0,133.41-152,145.44-224.18,12.03-72.17-2.19-333.53-134.51-427.58Z"
        />
        <path
          fill="var(--studio-logo-line, #ffc48a)"
          d="M531.9,200.15c-60.53-100.3-176.14-116.46-189.07-117.97-20.99,2.17-33.46,8.07-33.46,8.07,0,0-92.95,412.27,169.5,613.48,0,0,25.16-23.96,53.54-63.14-2.15.1-4.7,1.3-7.71,3.89-6.82,8.16-9.66,10.49-5.01,5.08,1.8-2.09,3.46-3.76,5.01-5.08,19.78-23.66,73.13-96.5,75-173.13,2.39-97.74-29.53-207.78-67.8-271.2ZM320.84,362s33.9,0,102.79-44.84l-21.87,33.9-71.08,21.87s1.09,99.51,22.96,147.63c0,0-27.34-19.68-32.81-158.57ZM480.76,167.87c-9.96,25.83-55.36,150.35-60.73,286.07l32.04,7.57v14.25l-32.46-7.1c-.04,2.08-.06,4.17-.08,6.26l40.19,8.46-2.19,15.31-37.94-8.62c1.09,65.4,12.82,131.59,43.41,189.05,0,0-46.56-60.28-48.94-190.31l-19.13-4.34,2.46-14.22,16.59,3.49c.02-2.08.05-4.19.08-6.3l-27.05-5.92,4.9-14.23,22.61,5.34c3.23-74.93,20.91-169.4,66.23-284.77,1.23-3.2,1.93-4.9,1.93-4.9-.65,1.64-1.29,3.27-1.93,4.9Z"
        />
        <path
          fill="var(--studio-logo-detail, #b4551a)"
          d="M519.69,649.57c-4.65,5.4-1.82,3.08,5.01-5.08-1.55,1.33-3.21,3-5.01,5.08Z"
        />
        <path
          fill="var(--studio-logo-highlight, #ffb066)"
          d="M611.18,423.79c-4.37-149.82-78.21-265.56-158.85-314.31-44.58-26.95-83.56-29.97-109.51-27.29,12.93,1.51,128.55,17.67,189.07,117.97,38.27,63.43,70.19,173.46,67.8,271.2-1.88,76.63-55.22,149.46-75,173.13,3.01-2.58,5.56-3.79,7.71-3.89,37.78-52.15,81.28-131.26,78.78-216.81Z"
        />
        <path
          fill="var(--studio-logo-line, #ffc48a)"
          d="M874.18,414.49s-63.43,181.53-5.47,200.12c57.96,18.59,30.62-5.47,77.64,38.27,0,0-323.15-51.94-517.25,278.86,0,0,18.43-113.18,213.16-243.59,194.73-130.41,4.78-196.02,4.78-196.02,0,0,84.97,5.47,227.14-77.64Z"
        />
      </g>
    </svg>
  )
}
