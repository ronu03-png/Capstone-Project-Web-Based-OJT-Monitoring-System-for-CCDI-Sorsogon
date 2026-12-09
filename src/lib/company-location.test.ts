import assert from "node:assert/strict";
import test from "node:test";
import { companyLocationInput, companyLocationParts } from "./company-location";

function locationForm(region: string, place = "") {
  const form = new FormData();
  form.set("locationRegion", region);
  form.set("locationPlace", place);
  return form;
}

test("outside locations save only the region even when an old form includes a city", () => {
  assert.deepEqual(companyLocationInput(locationForm("Outside Sorsogon", "  Tigaon, Camarines Sur  ")), {
    location: "Outside Sorsogon",
  });
});

test("region selection needs no separate city and rejects invalid regions", () => {
  assert.deepEqual(companyLocationInput(locationForm("Outside Sorsogon")), { location: "Outside Sorsogon" });
  assert.ok(companyLocationInput(locationForm("invalid", "Naga City")).error);
});

test("changing location to local or blank removes a stale outside place", () => {
  assert.deepEqual(companyLocationInput(locationForm("Sorsogon City", "Naga City")), { location: "Within Sorsogon" });
  assert.deepEqual(companyLocationInput(locationForm("", "Naga City")), { location: null });
});

test("within Sorsogon locations save only the region", () => {
  assert.deepEqual(companyLocationInput(locationForm("Within Sorsogon", "Sorsogon City")), { location: "Within Sorsogon" });
  assert.deepEqual(companyLocationInput(locationForm("Within Sorsogon")), { location: "Within Sorsogon" });
});

test("legacy local labels stay local and broad labels do not invent a city", () => {
  assert.deepEqual(companyLocationParts("Sorsogon Area"), { region: "Within Sorsogon", place: "" });
  assert.deepEqual(companyLocationParts("Sorsogon City"), { region: "Within Sorsogon", place: "Sorsogon City" });
  assert.deepEqual(companyLocationParts("Outside Sorsogon"), { region: "Outside Sorsogon", place: "" });
  assert.deepEqual(companyLocationParts(null), { region: "", place: "" });
});

test("legacy city suffixes display as regions and current selections round trip", () => {
  for (const region of ["Within Sorsogon", "Outside Sorsogon"]) {
    const saved = companyLocationInput(locationForm(region, "Example place"));
    assert.deepEqual(companyLocationParts(saved.location), { region, place: "" });
    assert.equal(companyLocationParts(`${region} - Example place`).region, region);
  }
});
