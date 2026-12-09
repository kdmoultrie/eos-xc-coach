import { scaleLinear } from 'd3';
export const targetScale = scaleLinear().domain([0, 100]).range([0, 100]).clamp(true);
