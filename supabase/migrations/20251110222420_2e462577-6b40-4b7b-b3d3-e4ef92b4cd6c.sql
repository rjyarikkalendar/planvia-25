-- Insert banner data for 3 latest trip plans
INSERT INTO public.banners (type, object_type, title, description, button, index, image, object_id)
VALUES 
  ('own', 'plan', 'Discover Tokyo', 'Experience the perfect blend of tradition and modernity', 'View Plan', 1, '/src/assets/banners/tokyo-banner.jpg', '069b619b-7505-4124-94a7-4add1c7c0cb7'),
  ('own', 'plan', 'Rome Historical Journey', 'Walk through the ancient history of the Eternal City', 'Explore Now', 2, '/src/assets/banners/rome-banner.jpg', '140adcc1-f041-4d6a-819e-e732b88727ad'),
  ('own', 'plan', 'Paris Romance', 'Fall in love with the City of Lights', 'Start Journey', 3, '/src/assets/banners/paris-banner.jpg', '05fb2db8-8878-4060-9969-90bd8eac5fe0');
