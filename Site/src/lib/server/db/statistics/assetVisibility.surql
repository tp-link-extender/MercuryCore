# Image assets are the textures of other assets, so they aren't counted on their own
SELECT visibility, count() AS total FROM asset WHERE type != 1 GROUP BY visibility;
