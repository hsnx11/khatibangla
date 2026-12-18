// Bangladesh divisions → districts (64). Upazila/area is typed by the customer at checkout.
const R = {
  Barishal: "Barguna,Barishal,Bhola,Jhalokati,Patuakhali,Pirojpur",
  Chattogram: "Bandarban,Brahmanbaria,Chandpur,Chattogram,Cumilla,Cox's Bazar,Feni,Khagrachhari,Lakshmipur,Noakhali,Rangamati",
  Dhaka: "Dhaka,Faridpur,Gazipur,Gopalganj,Kishoreganj,Madaripur,Manikganj,Munshiganj,Narayanganj,Narsingdi,Rajbari,Shariatpur,Tangail",
  Khulna: "Bagerhat,Chuadanga,Jashore,Jhenaidah,Khulna,Kushtia,Magura,Meherpur,Narail,Satkhira",
  Mymensingh: "Jamalpur,Mymensingh,Netrokona,Sherpur",
  Rajshahi: "Bogura,Chapainawabganj,Joypurhat,Naogaon,Natore,Pabna,Rajshahi,Sirajganj",
  Rangpur: "Dinajpur,Gaibandha,Kurigram,Lalmonirhat,Nilphamari,Panchagarh,Rangpur,Thakurgaon",
  Sylhet: "Habiganj,Moulvibazar,Sunamganj,Sylhet",
};
export const BD = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.split(",")]));
