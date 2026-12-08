// Demo endpoint: validates the registration and returns a reference number.
// Nothing is stored — swap this for a real database call when going live.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const errors = {};
  const required = ["orgName", "orgType", "country", "boardSize", "fullName", "jobTitle", "email"];
  for (const key of required) {
    if (!String(body[key] ?? "").trim()) errors[key] = "This field is required.";
  }
  if (body.email && !EMAIL.test(body.email)) errors.email = "Enter a valid work email.";
  // Phone is optional, but when given it must be a Nepali number: +977 and 10 digits.
  const phone = String(body.phone ?? "").replace(/[\s-]/g, "");
  if (phone && phone !== "+977" && !/^\+977\d{10}$/.test(phone)) {
    errors.phone = "Enter a Nepali number: +977 followed by 10 digits.";
  }
  if (!body.terms) errors.terms = "Please accept the terms to continue.";

  if (Object.keys(errors).length) {
    return Response.json({ errors }, { status: 422 });
  }

  const reference = "MTL-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  return Response.json({ reference, orgName: body.orgName.trim(), email: body.email.trim() });
}
