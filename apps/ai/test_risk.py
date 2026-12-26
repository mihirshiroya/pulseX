import unittest
from main import Activity, alerts


class RiskTest(unittest.TestCase):
    def test_spike(self):
        normal = [Activity(userid=str(i), volume=i % 10, ratio=0.1, jump=i % 3) for i in range(100)]
        spike = Activity(userid="spike", volume=20000, ratio=0.99, jump=90)
        self.assertIn("spike", alerts(normal + [spike]))
