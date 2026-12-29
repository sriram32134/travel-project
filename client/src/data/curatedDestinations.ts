import jaipurImg from "@/assets/landing/jaipur.jpg";
import rishikeshImg from "@/assets/landing/rishikesh.jpg";
import type { CuratedDestination } from "@/types/places";

/**
 * Curated offline-ready dataset of 30 popular Indian tourist attractions.
 * Images are verified local assets or Wikimedia Commons thumbnails.
 * Zero API calls are required to display these initial suggestions.
 */
export const CURATED_DESTINATIONS: CuratedDestination[] = [
  {
    id: "gateway-of-india",
    name: "Gateway of India",
    city: "Mumbai",
    state: "Maharashtra",
    category: "Monument",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Mumbai_03-2016_30_Gateway_of_India.jpg/330px-Mumbai_03-2016_30_Gateway_of_India.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "taj-mahal",
    name: "Taj Mahal",
    city: "Agra",
    state: "Uttar Pradesh",
    category: "Monument",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Taj_Mahal_%28Edited%29.jpeg/330px-Taj_Mahal_%28Edited%29.jpeg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "charminar",
    name: "Charminar",
    city: "Hyderabad",
    state: "Telangana",
    category: "Monument",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Charminar_Hyderabad_1.jpg/330px-Charminar_Hyderabad_1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "india-gate",
    name: "India Gate",
    city: "New Delhi",
    state: "Delhi",
    category: "Monument",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/India_Gate_%28All_India_War_Memorial%29.jpg/330px-India_Gate_%28All_India_War_Memorial%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "hawa-mahal",
    name: "Hawa Mahal",
    city: "Jaipur",
    state: "Rajasthan",
    category: "Palace",
    imageUrl: jaipurImg,
  },
  {
    id: "mysore-palace",
    name: "Mysore Palace",
    city: "Mysuru",
    state: "Karnataka",
    category: "Palace",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Mysore_Palace_Morning.jpg/330px-Mysore_Palace_Morning.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "marina-beach",
    name: "Marina Beach",
    city: "Chennai",
    state: "Tamil Nadu",
    category: "Beach",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Chennai_-_bird%27s-eye_view.jpg/330px-Chennai_-_bird%27s-eye_view.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "golden-temple",
    name: "Golden Temple",
    city: "Amritsar",
    state: "Punjab",
    category: "Temple",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/The_Golden_Temple_of_Amrithsar_7.jpg/330px-The_Golden_Temple_of_Amrithsar_7.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "howrah-bridge",
    name: "Howrah Bridge",
    city: "Kolkata",
    state: "West Bengal",
    category: "City Attraction",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Howrah_bridge_at_night.jpg/330px-Howrah_bridge_at_night.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "dudhsagar-falls",
    name: "Dudhsagar Falls",
    city: "Goa",
    state: "Goa",
    category: "Waterfall",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Doodhsagar_Fall.jpg/330px-Doodhsagar_Fall.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "qutub-minar",
    name: "Qutub Minar",
    city: "New Delhi",
    state: "Delhi",
    category: "Monument",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Qutb_Minar_2022.jpg/330px-Qutb_Minar_2022.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "red-fort",
    name: "Red Fort",
    city: "New Delhi",
    state: "Delhi",
    category: "Fort",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Delhi_fort.jpg/330px-Delhi_fort.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "elephanta-caves",
    name: "Elephanta Caves",
    city: "Mumbai",
    state: "Maharashtra",
    category: "Heritage",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Elephanta_Caves_Trimurti.jpg/330px-Elephanta_Caves_Trimurti.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "amer-fort",
    name: "Amer Fort",
    city: "Jaipur",
    state: "Rajasthan",
    category: "Fort",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg/330px-20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "mehrangarh-fort",
    name: "Mehrangarh Fort",
    city: "Jodhpur",
    state: "Rajasthan",
    category: "Fort",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Mehrangarh_Fort_sanhita.jpg/330px-Mehrangarh_Fort_sanhita.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "varanasi-ghats",
    name: "Varanasi Ghats",
    city: "Varanasi",
    state: "Uttar Pradesh",
    category: "Heritage",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Ahilya_Ghat_by_the_Ganges%2C_Varanasi.jpg/330px-Ahilya_Ghat_by_the_Ganges%2C_Varanasi.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "rishikesh",
    name: "Rishikesh",
    city: "Rishikesh",
    state: "Uttarakhand",
    category: "Nature",
    imageUrl: rishikeshImg,
  },
  {
    id: "munnar",
    name: "Munnar",
    city: "Munnar",
    state: "Kerala",
    category: "Hill Station",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Munnar_Overview.jpg/330px-Munnar_Overview.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "ooty",
    name: "Ooty",
    city: "Ooty",
    state: "Tamil Nadu",
    category: "Hill Station",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Ooty_lake.jpg/330px-Ooty_lake.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "darjeeling",
    name: "Darjeeling",
    city: "Darjeeling",
    state: "West Bengal",
    category: "Hill Station",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/DarjeelingTrainFruitshop_%282%29.jpg/330px-DarjeelingTrainFruitshop_%282%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "coorg",
    name: "Coorg",
    city: "Coorg",
    state: "Karnataka",
    category: "Hill Station",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Tadiandamol_Valley%2C_Western_Ghats.jpg/330px-Tadiandamol_Valley%2C_Western_Ghats.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "hampi",
    name: "Hampi",
    city: "Hampi",
    state: "Karnataka",
    category: "Heritage",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/330px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "konark-sun-temple",
    name: "Konark Sun Temple",
    city: "Konark",
    state: "Odisha",
    category: "Temple",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Konarka_Temple.jpg/330px-Konarka_Temple.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "ajanta-caves",
    name: "Ajanta Caves",
    city: "Aurangabad",
    state: "Maharashtra",
    category: "Heritage",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Ajanta_%2863%29.jpg/330px-Ajanta_%2863%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "ellora-caves",
    name: "Ellora Caves",
    city: "Aurangabad",
    state: "Maharashtra",
    category: "Heritage",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/en/thumb/f/fc/Kailash_temple_%28Ellora_cave_no_15%29_at_Verul.png/330px-Kailash_temple_%28Ellora_cave_no_15%29_at_Verul.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "dal-lake",
    name: "Dal Lake",
    city: "Srinagar",
    state: "Jammu & Kashmir",
    category: "Nature",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Dal_Lake_Hazratbal_Srinagar.jpg/330px-Dal_Lake_Hazratbal_Srinagar.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "nandi-hills",
    name: "Nandi Hills",
    city: "Bengaluru",
    state: "Karnataka",
    category: "Nature",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Sunrise_at_Nandi_Hills.jpg/330px-Sunrise_at_Nandi_Hills.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "ramoji-film-city",
    name: "Ramoji Film City",
    city: "Hyderabad",
    state: "Telangana",
    category: "City Attraction",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Ramoji_Film_City.jpg/330px-Ramoji_Film_City.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "jaisalmer-fort",
    name: "Jaisalmer Fort",
    city: "Jaisalmer",
    state: "Rajasthan",
    category: "Fort",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Jaisalmer_forteresse.jpg/330px-Jaisalmer_forteresse.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
  {
    id: "vivekananda-rock-memorial",
    name: "Vivekananda Rock Memorial",
    city: "Kanyakumari",
    state: "Tamil Nadu",
    category: "Monument",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/RockMemorial.jpg/330px-RockMemorial.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  },
];
