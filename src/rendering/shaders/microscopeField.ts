// Source microscope_field.gdshader. Explicit sample taps approximate mip LOD. See CREDITS.md.
import {organicMotion} from './organicMotion';
import {pondOptics} from './pondOptics';
import {waterInteractionShader} from './waterInteraction';
export const microscopeFieldShader=`
${organicMotion}
${pondOptics}
${waterInteractionShader}
uniform float clock;
uniform float motion;
uniform float detail;
uniform float dish;
uniform float3 water_grade;
uniform float3 water_base;
uniform float plate_turn;
uniform float plate_scale;
uniform float2 plate_offset;
uniform float2 light_direction;
uniform float sediment;
uniform float4 impulses[4]; // world x/y, age, strength
uniform shader pondPlate;
uniform float2 plateSize;

half4 main(float2 px) {
	float2 q = (px - float2(640.0, 450.0)) / 392.0;
	float r = length(q);
	if (r >= 1.14) return half4(0.011,0.022,0.028,1.0);
	// Settled material is almost stationary. Independent suspended organisms
	// supply the living motion; only slight optical refraction moves this plate.
	float2 base_uv = q*0.45+float2(0.5);
	base_uv = float2x2(float2(cos(plate_turn),sin(plate_turn)),float2(-sin(plate_turn),cos(plate_turn))) * (base_uv-float2(0.5)) * plate_scale + float2(0.5) + plate_offset;
	float t = clock * motion;
	float2 uv = base_uv;
	if (motion > 0.0) {
		float2 flow = float2(sin(t * 0.024) * 0.0015, (cos(t * 0.021 + 1.3) - cos(1.3)) * 0.0012);
		float2 shear = float2(sin(base_uv.y * 7.0 + t * 0.055), cos(base_uv.x * 8.0 - t * 0.048)) * 0.0012;
		uv += (flow + shear * (detail > 0.5 ? 1.0 : 0.35)) * motion;
		// Texture coordinates backtrace; particles move forward through this field.
		uv += (local_displacement(px,detail)-transported_water(px))/float2(1176.0,784.0)*0.48*motion;
		// Captures displace the water optically. These are soft travelling pressure
		// fronts in the sediment, never luminous rings drawn over the organisms.
		for (int i=0;i<4;i++) {
			if (impulses[i].w>0.001) {
				float2 delta = px-impulses[i].xy;
				float distance = length(delta);
				float front = (distance-18.0-impulses[i].z*34.0)/22.0;
				float pressure = exp(-front*front)*sin(front*2.2);
				uv += delta/max(distance,1.0)*pressure*0.0032*impulses[i].w*motion;
			}
		}
	}
	// A single filtered read on Light. Higher levels soften the edge detail
	// with a shallow focal spread, using three and six taps respectively.
	float2 atlas = uv * plateSize;
	float3 plate = float3(pondPlate.eval(atlas).rgb);
	if (detail > 0.5) {
		float2 diagonal = float2(2.6,1.8);
		plate = plate*0.52 + (float3(pondPlate.eval(atlas+diagonal).rgb)
			+ float3(pondPlate.eval(atlas-diagonal).rgb))*0.24;
	}
	if (detail > 1.5) {
		float2 deep = (float2(0.81 - base_uv.y * 0.62, 0.16 + base_uv.x * 0.62)
			+ float2(-sin(t * 0.019) * 0.002, sin(t * 0.023 + 0.7) * 0.0016) * motion) * plateSize;
		float2 d = float2(11.0,7.0);
		float3 distant = float3(pondPlate.eval(deep).rgb)*0.4
			+ (float3(pondPlate.eval(deep+d).rgb)+float3(pondPlate.eval(deep-d).rgb))*0.3;
		plate = mix(distant, plate, 0.90);
	}
	// Warm glass, green shallows and indigo depths share a still, darker
	// centre. Let sediment catch the light out beyond the inner cells.
	float rim = smoothstep(0.29,0.93,r);
	float3 tint = dish>1.5 ? float3(0.79,0.96,1.14)
		: (dish>0.5 ? float3(1.13,1.03,0.85) : float3(0.78,1.09,0.93));
	float3 floor_light = (water_base*0.88+float3(0.040,0.055,0.065))*tint;
	float exposure = (dish>1.5 ? 1.50 : 1.0)*sediment;
	float3 water = floor_light + plate*float3(0.24,0.27,0.29)*tint*exposure*(0.78+rim*0.58);
	water *= 1.0 - smoothstep(0.78, 1.03, r) * 0.24;
	water *= pond_illumination(px,t,light_direction);
	float lens_distance = (r - 0.997) * 210.0;
	float lens_edge = exp(-lens_distance*lens_distance);
	float facing = dot(normalize(q + float2(0.0001)), normalize(light_direction));
	float reflection = max(0.0,facing);
	water += float3(0.06, 0.10, 0.12) * lens_edge * reflection;
	water *= water_grade;
	// Most pixels are inside the glass. Avoid evaluating the machined rim,
	// reflections and chamfer in the playable part of the dish.
	if (r <= 1.003) return half4(water,1.0);
	float3 outside = float3(0.011, 0.022, 0.028);
	// Eyepiece: water light spills a little into the barrel, then a machined
	// retaining ring catches the same light as the specimens. Everything is
	// flat again by r = 1.14 so the reduced comfort layout shows no seam.
	float3 spill = water_grade * water_base * 1.2 * exp(-max(r - 1.0, 0.0) * 30.0) * 0.55;
	float3 barrel = outside + spill * (1.0 - smoothstep(1.06, 1.14, r));
	float ring = smoothstep(1.014, 1.019, r) * (1.0 - smoothstep(1.040, 1.046, r));
	float striation = sin(r * 2600.0) * 0.5 + 0.5;
	float3 metal = float3(0.034, 0.050, 0.056) + float3(0.020, 0.026, 0.028) * striation * 0.35;
	metal += float3(0.26, 0.31, 0.32) * pow(max(facing, 0.0), 5.0) * (0.55 + 0.45 * striation);
	metal += float3(0.05, 0.065, 0.07) * pow(max(-facing, 0.0), 10.0);
	float bevel = (r - 1.0185) * 900.0;
	float chamfer = exp(-bevel*bevel) * (0.35 + 0.65 * max(facing, 0.0));
	float groove = (r - 1.047) * 700.0;
	float gap = exp(-groove*groove);
	barrel = mix(barrel, metal, ring);
	barrel += float3(0.30, 0.37, 0.38) * chamfer;
	barrel *= 1.0 - gap * 0.6;
	float3 color = mix(water, barrel, smoothstep(1.003, 1.016, r));
	return half4(color,1.0);
}
`;
