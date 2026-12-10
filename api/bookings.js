const SERVICES = Object.freeze({
  "ac-diagnosis": { name: "AC check-up & diagnosis", price: 299 },
  "split-ac-cleaning": { name: "Split AC deep cleaning", price: 499 },
  "water-leak-repair": { name: "AC water-leak repair", price: 349 },
  "ac-installation": { name: "AC installation visit", price: 699 },
  "ac-uninstallation": { name: "AC uninstallation visit", price: 399 },
  "gas-cooling-inspection": { name: "Gas & cooling inspection", price: 399 },
  "window-ac-servicing": { name: "Window AC servicing", price: 449 },
  "truck-ac-servicing": { name: "Truck AC servicing", price: 900 },
  "ac-startup-repair": { name: "AC not turning on?", price: 299 }
});

function respond(res, status, message) {
  return res.status(status).json({ message });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return respond(res, 405, "Only POST requests are supported.");
  }

  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host.toLowerCase() !== String(req.headers.host || "").toLowerCase()) {
        return respond(res, 403, "This booking request is not allowed.");
      }
    } catch {
      return respond(res, 403, "This booking request is not allowed.");
    }
  }

  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > 4096) {
    return respond(res, 413, "The booking request is too large.");
  }

  const body = typeof req.body === "string"
    ? (() => {
        try {
          return JSON.parse(req.body);
        } catch {
          return null;
        }
      })()
    : req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return respond(res, 400, "Please submit a valid booking request.");
  }

  const serviceId = typeof body.serviceId === "string" ? body.serviceId : "";
  const service = SERVICES[serviceId];
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";

  if (!service) {
    return respond(res, 400, "Please select a valid service.");
  }
  if (body.consent !== true) {
    return respond(res, 400, "Please agree to the contact information notice before submitting.");
  }
  if (name.length < 2 || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)) {
    return respond(res, 400, "Enter a name between 2 and 100 characters.");
  }
  if (contact.length < 5 || contact.length > 120 || /[\u0000-\u001f\u007f]/.test(contact)) {
    return respond(res, 400, "Enter a valid email address or phone number.");
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Booking storage is not configured: Supabase environment variables are missing.");
    return respond(res, 503, "Online booking is not configured yet. Please contact the business directly.");
  }

  let endpoint;
  try {
    endpoint = new URL("/rest/v1/bookings", supabaseUrl);
  } catch {
    console.error("Booking storage is not configured: SUPABASE_URL is invalid.");
    return respond(res, 503, "Online booking is not configured yet. Please contact the business directly.");
  }

  let upstream;
  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        service_id: serviceId,
        service_name: service.name,
        visit_price: service.price,
        customer_name: name,
        customer_contact: contact
      })
    });
  } catch (error) {
    console.error("Could not reach Supabase to save a booking:", error);
    return respond(res, 502, "We could not save your request. Please try again or contact the business directly.");
  }

  if (!upstream.ok) {
    console.error(`Supabase rejected a booking (HTTP ${upstream.status}).`);
    return respond(res, 502, "We could not save your request. Please try again or contact the business directly.");
  }

  return respond(res, 201, "Your booking request has been saved.");
};
